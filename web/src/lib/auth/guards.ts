import "server-only";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import type { AdminPermission, CompanyRole, CurrentUser, Role } from "@/contracts/auth";
import { FixedWindowLimiter } from "@/lib/rate-limit";
import { href } from "@/lib/routes";
import { getCurrentUser } from "./current-user";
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

/** Per-client limits for public actions: `max` submissions per `windowMs`. */
export const PUBLIC_ACTION_LIMITS = {
  contact: { max: 5, windowMs: 10 * 60_000 },
} as const;

export type PublicActionKey = keyof typeof PUBLIC_ACTION_LIMITS;

type G = typeof globalThis & { __ecPublicLimits?: Map<PublicActionKey, FixedWindowLimiter> };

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
}

/** IPv4 or IPv6 characters only, at most 45 long: anything else is not an address. */
const IP = /^[0-9a-fA-F:.]{2,45}$/;

/**
 * The client's address: the first X-Forwarded-For hop, else X-Real-IP, else null. Deployment
 * assumption: the proxy in front of Next overwrites these headers, so clients cannot choose them.
 */
export async function clientIp(): Promise<string | null> {
  const h = await headers();
  const first = h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? h.get("x-real-ip")?.trim();
  return first && IP.test(first) ? first : null;
}

export type PublicActionGate =
  | { allowed: true; user: CurrentUser | null; clientIp: string | null }
  | { allowed: false; user: CurrentUser | null; clientIp: string | null; retryAfter: number };

/**
 * The guard for public actions (anyone may call them). Never redirects; a stale or tampered
 * session is simply nobody. Counts this call against the client's fixed-window limit for `key`
 * (keyed on clientIp(), or "unknown"), in both service modes. Public Server Actions call it first.
 */
export async function publicActionGuard(key: PublicActionKey): Promise<PublicActionGate> {
  const ip = await clientIp();
  const verdict = limiterFor(key).hit(ip ?? "unknown");
  const user = await getCurrentUser();
  return verdict.allowed ? { allowed: true, user, clientIp: ip } : { allowed: false, user, clientIp: ip, retryAfter: verdict.retryAfter };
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
