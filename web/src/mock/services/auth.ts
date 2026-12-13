import "server-only";
import { timingSafeEqual } from "node:crypto";
import type { AuthResult, CurrentUser } from "@/contracts/auth";
import type { AuthService } from "@/contracts/services";
import { DEMO_ACCOUNTS, demoPassword } from "../fixtures/users";
import type { MockContext } from "../index";
import { RateLimiter } from "../rate-limit";
import { getStore, registerSeed, type Store } from "../store";

const MAX_FAILURES = 5;
const WINDOW_MS = 15 * 60_000;
const SCENARIO_RETRY_AFTER = 60;

type Login = { email: string; phone: string; twofa: boolean };

registerSeed("users", (s) => {
  const accounts = Object.values(DEMO_ACCOUNTS);
  s.data["users"] = new Map(accounts.map((a) => [a.user.id, structuredClone(a.user)]));
  s.data["users.logins"] = new Map<string, Login>(accounts.map((a) => [a.user.id, { email: a.email.toLowerCase(), phone: a.phone, twofa: a.twofa }]));
  // Real clock: MOCK_NOW freezes page dates, and a frozen clock would make a lockout permanent.
  s.data["users.limiter"] = new RateLimiter({ max: MAX_FAILURES, windowMs: WINDOW_MS, now: Date.now });
});

/** The stored users by id (shared, mutable). For mock services and tests only. */
export function usersInStore(s: Store): Map<string, CurrentUser> {
  return s.data["users"] as Map<string, CurrentUser>;
}

function storeLimiter(s: Store): RateLimiter {
  return s.data["users.limiter"] as RateLimiter;
}

// Helpers live outside the class: every class method must be an AuthService method (see endpoints.test).

function loginsInStore(s: Store): Map<string, Login> {
  return s.data["users.logins"] as Map<string, Login>;
}

function findUserId(s: Store, ident: string): string | null {
  if (!ident) return null;
  for (const [id, login] of loginsInStore(s)) if (ident === login.email || ident === login.phone) return id;
  return null;
}

function passwordOk(given: string): boolean {
  const expected = demoPassword(); // null outside mock mode: nobody signs in
  if (!expected || typeof given !== "string") return false;
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Demo sign-in. Every demo account shares one dev-only password, accepted only in mock mode. */
export class MockAuthService implements AuthService {
  constructor(
    protected readonly ctx: MockContext,
    private readonly opts: { limiter?: RateLimiter } = {},
  ) {}

  async authenticate(identifier: string, password: string): Promise<AuthResult> {
    if (this.ctx.flags.has("rate_limited")) return { status: "rate_limited", retryAfter: SCENARIO_RETRY_AFTER };
    const key = (typeof identifier === "string" ? identifier : "").trim().toLowerCase();
    const limiter = this.opts.limiter ?? storeLimiter(getStore());
    const state = limiter.check(key);
    if (state.limited) return { status: "rate_limited", retryAfter: state.retryAfter };
    const s = getStore();
    const userId = findUserId(s, key);
    if (!userId || !passwordOk(password)) {
      limiter.hit(key);
      return { status: "invalid" };
    }
    limiter.reset(key);
    const twofa = loginsInStore(s).get(userId)?.twofa || this.ctx.flags.has("twofa");
    return { status: twofa ? "needs_2fa" : "ok", userId };
  }

  /** Mock sessions are in-process: the session token is not checked (a wiped or reset store ends them). */
  async getUser(userId: string): Promise<CurrentUser | null> {
    const user = typeof userId === "string" ? usersInStore(getStore()).get(userId) : undefined;
    if (!user) return null;
    const copy = structuredClone(user);
    if (this.ctx.flags.has("email_unverified")) copy.emailVerified = false;
    if (this.ctx.flags.has("phone_unverified")) copy.phoneVerified = false;
    return copy;
  }

  /** Nothing to revoke: the cookie is the whole mock session. */
  async logout(): Promise<void> {}
}
