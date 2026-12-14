import "server-only";
import { randomBytes } from "node:crypto";
import { getIronSession, unsealData, type IronSession, type SessionOptions } from "iron-session";
import { cookies } from "next/headers";
import { safeNext } from "./safe-next";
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
  /** What the pending visitor still has to do. Set together with `pendingAt`; never with `userId`. */
  pending?: PendingKind;
  /** The 2FA challenge from the password step (only verifyTotp accepts it). */
  pendingToken?: string;
  /** Where to go once signed in (already through safeNext). */
  pendingNext?: string;
  /** When the pending step started (ms since epoch). */
  pendingAt?: number;
  /** Wrong codes so far in this pending step. */
  pendingTries?: number;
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

/**
 * Steps between "not signed in" and "signed in": a second factor after the password (`2fa`), a role
 * after a social sign-up (`role`), and the visitor who just signed up and is waiting for the email
 * (`verify_email`; `pendingUserId` is unset when the address was already in use, which the visitor
 * must not be able to tell).
 */
export type PendingKind = "2fa" | "role" | "verify_email";

/** How long each pending step lasts. */
export const PENDING_TTL_MS: Readonly<Record<PendingKind, number>> = {
  "2fa": 10 * 60_000,
  role: 30 * 60_000,
  verify_email: 60 * 60_000,
};

export type Pending = { userId?: string; token?: string; next: string; tries: number };

/**
 * Start a pending step. Like startSession this rotates: everything in the old session (a signed-in
 * user included) is dropped and a new `csrf` issued. Nobody is signed in until startSession.
 */
export async function startPending(kind: PendingKind, opts: { userId?: string; token?: string; next?: string } = {}): Promise<void> {
  const session = await getSession();
  for (const key of Object.keys(session) as (keyof SessionData)[]) delete session[key];
  session.csrf = token();
  session.pending = kind;
  if (opts.userId) session.pendingUserId = opts.userId;
  if (opts.token) session.pendingToken = opts.token;
  session.pendingNext = safeNext(opts.next, "");
  session.pendingAt = Date.now();
  session.pendingTries = 0;
  session.issuedAt = session.pendingAt;
  await session.save();
}

/** The pending step of `kind` for this request, or null (none, another kind, or past its time). */
export async function readPending(kind: PendingKind): Promise<Pending | null> {
  const s = await getSession();
  if (s.pending !== kind || s.userId || typeof s.pendingAt !== "number") return null;
  if (Date.now() - s.pendingAt >= PENDING_TTL_MS[kind]) return null;
  if ((kind === "2fa" || kind === "role") && !s.pendingUserId) return null;
  return {
    ...(s.pendingUserId ? { userId: s.pendingUserId } : {}),
    ...(s.pendingToken ? { token: s.pendingToken } : {}),
    next: safeNext(s.pendingNext, ""),
    tries: typeof s.pendingTries === "number" ? s.pendingTries : 0,
  };
}

/** Count one wrong code in the pending step; returns the new count. */
export async function countPendingTry(): Promise<number> {
  const s = await getSession();
  s.pendingTries = (typeof s.pendingTries === "number" ? s.pendingTries : 0) + 1;
  await s.save();
  return s.pendingTries;
}

/** Sign out: the cookie is removed. */
export async function endSession(): Promise<void> {
  (await getSession()).destroy();
}
