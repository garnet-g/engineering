import "server-only";
import { isIP } from "node:net";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import type { AdminPermission, CompanyRole, CurrentUser, Role } from "@/contracts/auth";
import { FixedWindowLimiter, type FixedWindowResult } from "@/lib/rate-limit";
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
 * With no trusted client address, every visitor would share one bucket, so one visitor could lock
 * everyone out. Instead:
 * - contact keeps a shared "unknown" bucket at its usual limit (nothing to lock out but spam);
 * - the credential keys count against a site-wide ceiling set far above normal traffic, which
 *   still caps mass password or code spraying;
 * - the other sign-in keys skip the per-client limit and rely on the per-identifier, per-account
 *   and per-challenge limits.
 */
const SHARED_WHEN_UNKNOWN: ReadonlySet<PublicActionKey> = new Set(["contact"]);

export const UNKNOWN_CLIENT_LIMITS = {
  login: { max: 600, windowMs: 10 * 60_000 },
  twofa: { max: 300, windowMs: 10 * 60_000 },
  signup: { max: 100, windowMs: 10 * 60_000 },
} as const satisfies Partial<Record<PublicActionKey, { max: number; windowMs: number }>>;

/**
 * Per-identifier windows the BFF keeps in both service modes, so email and text bombing stays
 * bounded: reset links and sign-ups per email or phone, resends per account. With a trusted client
 * address the window is per identifier and address, so an attacker spending the quota for someone
 * else's email never blocks that person's own requests; without one it is per identifier only,
 * with a looser reset cap (the backend's own per-account send limit is the backstop). Over the
 * limit, the caller answers exactly as if it had sent (no enumeration).
 */
export const IDENTIFIER_LIMITS = {
  forgot: { max: 3, windowMs: 60 * 60_000 },
  signup: { max: 3, windowMs: 60 * 60_000 },
  resend: { max: 3, windowMs: 10 * 60_000 },
} as const;

/** IDENTIFIER_LIMITS overrides when no client address is known. */
const IDENTIFIER_LIMITS_UNKNOWN_CLIENT: Partial<Record<IdentifierLimitKey, { max: number; windowMs: number }>> = {
  forgot: { max: 5, windowMs: 60 * 60_000 },
};

export type IdentifierLimitKey = keyof typeof IDENTIFIER_LIMITS;

type G = typeof globalThis & { __ecLimits?: Map<string, FixedWindowLimiter> };

/** One limiter per name, made on first use and kept across module reloads (dev). */
function limiter(name: string, limit: { max: number; windowMs: number }): FixedWindowLimiter {
  const g = globalThis as G;
  g.__ecLimits ??= new Map();
  let lim = g.__ecLimits.get(name);
  if (!lim) {
    lim = new FixedWindowLimiter({ ...limit, now: () => Date.now() });
    g.__ecLimits.set(name, lim);
  }
  return lim;
}

/**
 * Count one use of `identifier` (an email or phone, normalised here; or a user id) for `key`,
 * from `ip` (the gate's clientIp). False once its window is full.
 */
export function identifierLimit(key: IdentifierLimitKey, identifier: string, ip: string | null): boolean {
  const id = normaliseIdentifier(identifier);
  if (ip !== null) return limiter(`id:${key}:client`, IDENTIFIER_LIMITS[key]).hit(`${id}|${ip}`).allowed;
  return limiter(`id:${key}:any`, IDENTIFIER_LIMITS_UNKNOWN_CLIENT[key] ?? IDENTIFIER_LIMITS[key]).hit(id).allowed;
}

/**
 * Per-user limits for signed-in work that costs something (storage, an employer's inbox), counted
 * by user id in both service modes. Generous: they only stop scripts and runaway clients.
 */
export const USER_ACTION_LIMITS = {
  uploadSign: { max: 30, windowMs: 10 * 60_000 },
  apply: { max: 20, windowMs: 10 * 60_000 },
  profileSave: { max: 120, windowMs: 10 * 60_000 },
  withdraw: { max: 30, windowMs: 10 * 60_000 },
  alertChange: { max: 60, windowMs: 10 * 60_000 },
  savedChange: { max: 120, windowMs: 10 * 60_000 },
} as const;

export type UserActionKey = keyof typeof USER_ACTION_LIMITS;

/** Count one use of `key` by `userId`; a refusal carries whole seconds to wait. */
export function userActionLimit(key: UserActionKey, userId: string): FixedWindowResult {
  return limiter(`user:${key}`, USER_ACTION_LIMITS[key]).hit(userId);
}

/** Forget every public-action and identifier count (tests). */
export function resetPublicActionLimits(): void {
  (globalThis as G).__ecLimits?.clear();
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
 * (keyed on clientIp()), in both service modes. With no trusted address: `contact` uses a shared
 * bucket, the credential keys a site-wide ceiling (UNKNOWN_CLIENT_LIMITS), the rest no per-client
 * limit (see SHARED_WHEN_UNKNOWN).
 * A refused call returns before the session is looked up, so spam never reaches the backend.
 * Public Server Actions call it first.
 */
export async function publicActionGuard(key: PublicActionKey): Promise<PublicActionGate> {
  const ip = await clientIp();
  let verdict: FixedWindowResult | null = null;
  if (ip !== null || SHARED_WHEN_UNKNOWN.has(key)) {
    verdict = limiter(`client:${key}`, PUBLIC_ACTION_LIMITS[key]).hit(ip ?? "unknown");
  } else if (key in UNKNOWN_CLIENT_LIMITS) {
    const k = key as keyof typeof UNKNOWN_CLIENT_LIMITS;
    verdict = limiter(`site:${k}`, UNKNOWN_CLIENT_LIMITS[k]).hit("site");
  }
  if (verdict && !verdict.allowed) return { allowed: false, retryAfter: verdict.retryAfter };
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
