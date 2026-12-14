import "server-only";
import { isIP } from "node:net";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import type { AdminPermission, CompanyRole, CurrentUser, Role } from "@/contracts/auth";
import { FixedWindowLimiter } from "@/lib/rate-limit";
import { href } from "@/lib/routes";
import { getCurrentUser } from "./current-user";
import { normaliseIdentifier } from "./identifier";
import { PATH_HEADER } from "./rules";
import { loginUrl, safeNext, sameSitePath } from "./safe-next";

export { PATH_HEADER };

/**
 * The page a visitor should come back to after signing in, always through safeNext ("/" otherwise).
 * A Server Action posts to the page it was used on, so its same-site Referer names that page; other
 * requests use the path the middleware recorded. If the middleware never ran (matcher gap) and there
 * is no usable Referer, the fallback is "/".
 */
export async function currentPage(): Promise<string> {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const fromReferer = () => sameSitePath(h.get("referer"), host);
  const fromPath = () => h.get(PATH_HEADER);
  // A page request's Referer is the page before it, not this one: only actions use it.
  const candidates = h.has("next-action") ? [fromReferer(), fromPath()] : [fromPath()];
  for (const c of candidates) {
    const safe = safeNext(c, "");
    if (safe) return safe;
  }
  return "/";
}

/** Why a signed-in user sees the 403 page; the page shows a fixed message for each. */
export type ForbiddenReason = "verify_email";

function forbidden(reason?: ForbiddenReason): never {
  redirect(reason ? href("errors.forbidden", {}, { reason }) : href("errors.forbidden"));
}

/**
 * The signed-in user, or a redirect to `/login?next=...` (`next` given, else the current page).
 * In a Server Action this is how an expired session ends up on the login page: Next follows the
 * redirect on the client instead of failing silently.
 */
export async function requireUser(next?: string): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (user) return user;
  redirect(loginUrl(next !== undefined ? safeNext(next, "/") : await currentPage()));
}

/**
 * Per-client limits for public actions: `max` submissions per `windowMs`. These sit in front of the
 * per-account limits the backend (or mock) keeps; sign-in limits are generous because people behind
 * one address (an office, a mobile carrier) share them.
 */
export const PUBLIC_ACTION_LIMITS = {
  contact: { max: 5, windowMs: 10 * 60_000 },
  login: { max: 30, windowMs: 10 * 60_000 },
  twofa: { max: 20, windowMs: 10 * 60_000 },
  signup: { max: 10, windowMs: 10 * 60_000 },
  complete: { max: 10, windowMs: 10 * 60_000 },
  forgot: { max: 10, windowMs: 10 * 60_000 },
  reset: { max: 20, windowMs: 10 * 60_000 },
  resend: { max: 10, windowMs: 10 * 60_000 },
  otp: { max: 20, windowMs: 10 * 60_000 },
} as const;

export type PublicActionKey = keyof typeof PUBLIC_ACTION_LIMITS;

/**
 * Keys that still count against one shared "unknown" bucket when no client address can be trusted.
 * Only the contact form: for the sign-in keys a shared bucket would let one visitor lock everyone
 * out, so they rely on the per-identifier, per-account and per-challenge limits instead.
 */
const SHARED_WHEN_UNKNOWN: ReadonlySet<PublicActionKey> = new Set(["contact"]);

/**
 * Per-identifier windows the BFF keeps in both service modes, so email and text bombing stays
 * bounded even without a client address: reset links and sign-ups per email or phone, resends per
 * account. Over the limit, the caller answers exactly as if it had sent (no enumeration).
 */
export const IDENTIFIER_LIMITS = {
  forgot: { max: 3, windowMs: 60 * 60_000 },
  signup: { max: 3, windowMs: 60 * 60_000 },
  resend: { max: 3, windowMs: 10 * 60_000 },
} as const;

export type IdentifierLimitKey = keyof typeof IDENTIFIER_LIMITS;

type G = typeof globalThis & {
  __ecPublicLimits?: Map<PublicActionKey, FixedWindowLimiter>;
  __ecIdentifierLimits?: Map<IdentifierLimitKey, FixedWindowLimiter>;
};

/**
 * Count one use of `identifier` (an email or phone, normalised here; or a user id) for `key`.
 * False once its window is full.
 */
export function identifierLimit(key: IdentifierLimitKey, identifier: string): boolean {
  const g = globalThis as G;
  g.__ecIdentifierLimits ??= new Map();
  let lim = g.__ecIdentifierLimits.get(key);
  if (!lim) {
    lim = new FixedWindowLimiter({ ...IDENTIFIER_LIMITS[key], now: () => Date.now() });
    g.__ecIdentifierLimits.set(key, lim);
  }
  return lim.hit(normaliseIdentifier(identifier)).allowed;
}

function limiterFor(key: PublicActionKey): FixedWindowLimiter {
  const g = globalThis as G;
  g.__ecPublicLimits ??= new Map();
  let lim = g.__ecPublicLimits.get(key);
  if (!lim) {
    lim = new FixedWindowLimiter({ ...PUBLIC_ACTION_LIMITS[key], now: () => Date.now() });
    g.__ecPublicLimits.set(key, lim);
  }
  return lim;
}

/** Forget every public-action count (tests). */
export function resetPublicActionLimits(): void {
  (globalThis as G).__ecPublicLimits?.clear();
  (globalThis as G).__ecIdentifierLimits?.clear();
}

/** Largest TRUSTED_PROXY_HOPS taken seriously; anything else is treated as 0 (no trusted proxy). */
const MAX_PROXY_HOPS = 10;

/**
 * How many reverse proxies in front of Next append to X-Forwarded-For and can be trusted
 * (TRUSTED_PROXY_HOPS, an integer 0..10, default 0). Invalid values count as 0, the safe choice.
 */
export function trustedProxyHops(): number {
  const raw = process.env.TRUSTED_PROXY_HOPS?.trim() ?? "";
  if (!/^\d{1,2}$/.test(raw)) return 0;
  const n = Number(raw);
  return n <= MAX_PROXY_HOPS ? n : 0;
}

/**
 * The client's address as reported by the trusted proxies, or null. With TRUSTED_PROXY_HOPS = 0
 * (the default) the headers are ignored: anyone can send them. With N > 0 it is the Nth
 * X-Forwarded-For entry from the right, the one the outermost trusted proxy appended; entries to
 * its left are client-controlled and never used. X-Real-IP is never read. Too few entries or a
 * value that is not an IP address gives null.
 */
export async function clientIp(): Promise<string | null> {
  const hops = trustedProxyHops();
  if (hops === 0) return null;
  const entries = ((await headers()).get("x-forwarded-for") ?? "").split(",").map((e) => e.trim());
  if (entries.length < hops) return null;
  const candidate = entries[entries.length - hops] ?? "";
  return isIP(candidate) ? candidate : null;
}

export type PublicActionGate =
  | { allowed: true; user: CurrentUser | null; clientIp: string | null }
  | { allowed: false; retryAfter: number };

/**
 * The guard for public actions (anyone may call them). Never redirects; a stale or tampered
 * session is simply nobody. Counts this call against the client's fixed-window limit for `key`
 * (keyed on clientIp()), in both service modes. With no trusted address only `contact` uses a
 * shared "unknown" bucket; the sign-in keys skip the per-client limit (see SHARED_WHEN_UNKNOWN).
 * A refused call returns before the session is looked up, so spam never reaches the backend.
 * Public Server Actions call it first.
 */
export async function publicActionGuard(key: PublicActionKey): Promise<PublicActionGate> {
  const ip = await clientIp();
  if (ip !== null || SHARED_WHEN_UNKNOWN.has(key)) {
    const verdict = limiterFor(key).hit(ip ?? "unknown");
    if (!verdict.allowed) return { allowed: false, retryAfter: verdict.retryAfter };
  }
  return { allowed: true, user: await getCurrentUser(), clientIp: ip };
}

/**
 * Signed in with a role other than `roles`: the 403 page, never the login page. Pages cannot set a
 * status; the normal path already got the 403 rewrite from middleware, so this is defence in depth
 * (matcher gaps, Server Actions posted to any path).
 */
export async function requireRole(...roles: Role[]): Promise<CurrentUser> {
  const user = await requireUser();
  if (!roles.includes(user.role)) forbidden();
  return user;
}

/** Employer team members whose company role is one of `roles`. */
export async function requireCompanyRole(...roles: CompanyRole[]): Promise<CurrentUser> {
  const user = await requireUser();
  if (user.role !== "employer" || !user.companyRole || !roles.includes(user.companyRole)) forbidden();
  return user;
}

/** Admins holding `permission`. */
export async function requirePermission(permission: AdminPermission): Promise<CurrentUser> {
  const user = await requireUser();
  if (user.role !== "admin" || !user.permissions.includes(permission)) forbidden();
  return user;
}

/** Admins holding at least one permission (the admin dashboard). */
export async function requireAnyPermission(): Promise<CurrentUser> {
  const user = await requireUser();
  if (user.role !== "admin" || user.permissions.length === 0) forbidden();
  return user;
}

/** Signed-in users whose email address is verified. */
export async function requireVerifiedEmail(): Promise<CurrentUser> {
  const user = await requireUser();
  if (!user.emailVerified) forbidden("verify_email");
  return user;
}
