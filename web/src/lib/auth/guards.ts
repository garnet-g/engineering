import "server-only";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import type { AdminPermission, CompanyRole, CurrentUser, Role } from "@/contracts/auth";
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

/**
 * The guard for public actions (anyone may call them): the signed-in user or null, never a
 * redirect. A stale or tampered session is simply nobody. Public Server Actions call it first, so
 * every action starts with a guard that states who may use it.
 */
export async function optionalUser(): Promise<CurrentUser | null> {
  return getCurrentUser();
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
