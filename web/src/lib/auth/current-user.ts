import "server-only";
import { cache } from "react";
import type { CurrentUser } from "@/contracts/auth";
import type { Services } from "@/contracts/services";
import { getServices, type RequestCookies } from "@/services";
import { getSession, readSession, SESSION_COOKIE, type SessionData } from "./session";

/** The signed-in user for a session, re-read through AuthService so revocation applies at once. */
export async function userForSession(services: Services, session: Pick<SessionData, "userId" | "sid">): Promise<CurrentUser | null> {
  if (typeof session.userId !== "string" || !session.userId) return null;
  return services.auth.getUser(session.userId, typeof session.sid === "string" && session.sid ? session.sid : null);
}

/**
 * The signed-in user for this request, or null. Read once per request (React cache). In mock mode
 * the `email_unverified` and `phone_unverified` scenarios are applied by the mock AuthService.
 * A pending (2FA) user is not signed in.
 */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const session = await getSession();
  if (!session.userId) return null;
  return userForSession(await getServices(), session);
});

/** Middleware version: the session from the request's cookie, services bound to the request. */
export async function currentUserFromRequest(req: { cookies: RequestCookies }): Promise<CurrentUser | null> {
  const session = await readSession(req.cookies.get(SESSION_COOKIE)?.value);
  if (!session.userId) return null;
  return userForSession(await getServices(req), session);
}
