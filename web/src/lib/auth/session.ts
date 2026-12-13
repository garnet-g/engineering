import "server-only";
import { randomBytes } from "node:crypto";
import { getIronSession, unsealData, type IronSession, type SessionOptions } from "iron-session";
import { cookies } from "next/headers";
import { sessionPassword } from "./secret";

export { sessionPassword };

/** What the sealed `ec_session` cookie holds: ids only. The user is re-read on every request. */
export type SessionData = {
  /** Session id; in http mode, the backend's session token. Rotated on every sign-in. */
  sid?: string;
  /** Signed-in user. */
  userId?: string;
  /** Password checked, second factor (or role choice) still to come. Not signed in. */
  pendingUserId?: string;
  /** Token for `x-csrf-token` on non-action POST route handlers. Rotated with `sid`. */
  csrf?: string;
  /** When this session was started (ms since epoch). */
  issuedAt?: number;
};

export const SESSION_COOKIE = "ec_session";
/** Cookie Max-Age: 7 days. */
export const SESSION_MAX_AGE = 604_800;
/** Seal lifetime: a minute longer than the cookie, so the cookie always goes first. */
export const SESSION_TTL = SESSION_MAX_AGE + 60;

/** Secure everywhere except development and test (plain http on localhost). */
function secureCookie(): boolean {
  const env = process.env.NODE_ENV;
  return env !== "development" && env !== "test";
}

export function sessionOptions(): SessionOptions {
  return {
    cookieName: SESSION_COOKIE,
    password: sessionPassword(),
    ttl: SESSION_TTL,
    cookieOptions: { httpOnly: true, sameSite: "lax", secure: secureCookie(), path: "/", maxAge: SESSION_MAX_AGE },
  };
}

/** The session for this request (pages, layouts, Server Actions, route handlers). */
export async function getSession(): Promise<IronSession<SessionData>> {
  return getIronSession<SessionData>(await cookies(), sessionOptions());
}

/** Unseal a raw cookie value (middleware). Missing, expired, tampered or foreign: an empty session. */
export async function readSession(value: string | undefined): Promise<SessionData> {
  if (!value) return {};
  try {
    const data = await unsealData<SessionData>(value, { password: sessionPassword(), ttl: SESSION_TTL });
    return data && typeof data === "object" ? data : {};
  } catch {
    return {};
  }
}

const token = () => randomBytes(24).toString("hex");

/**
 * Sign `userId` in. Everything in the old session is dropped and a new `sid` and `csrf` are issued
 * (rotation on login, 2FA completion and role completion). `sid` is the backend's session token in
 * http mode; mock mode makes one up.
 */
export async function startSession(userId: string, opts: { sid?: string } = {}): Promise<void> {
  const session = await getSession();
  for (const key of Object.keys(session) as (keyof SessionData)[]) delete session[key];
  session.sid = opts.sid ?? token();
  session.csrf = token();
  session.userId = userId;
  session.issuedAt = Date.now();
  await session.save();
}

/** Sign out: the cookie is removed. */
export async function endSession(): Promise<void> {
  (await getSession()).destroy();
}
