import { randomBytes } from "node:crypto";
import { sealData } from "iron-session";
import { SESSION_COOKIE, SESSION_TTL, sessionPassword, type SessionData } from "@/lib/auth/session";
import { DEMO_ACCOUNTS, type AccountKey } from "@/mock/fixtures/users";

/** Seal session data the way the app does, so tests can send a real `ec_session` cookie. */
export function sealSession(data: SessionData): Promise<string> {
  return sealData(data, { password: sessionPassword(), ttl: SESSION_TTL });
}

/** A real sealed session for a demo account: `{ ec_session: <seal> }` plus the data inside it. */
export async function sessionCookieFor(account: AccountKey): Promise<{ cookie: string; jar: Record<string, string>; data: SessionData }> {
  const data: SessionData = {
    sid: randomBytes(16).toString("hex"),
    userId: DEMO_ACCOUNTS[account].user.id,
    csrf: randomBytes(16).toString("hex"),
    issuedAt: Date.now(),
  };
  const seal = await sealSession(data);
  return { cookie: `${SESSION_COOKIE}=${seal}`, jar: { [SESSION_COOKIE]: seal }, data };
}
