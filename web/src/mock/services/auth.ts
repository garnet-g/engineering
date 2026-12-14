import "server-only";
import { randomBytes, scrypt as scryptCb, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import type {
  AuthResult,
  CurrentUser,
  RegisterEmployerInput,
  RegisterEngineerInput,
  SignupRole,
  TotpResult,
  VerifyEmailResult,
} from "@/contracts/auth";
import type { FormState } from "@/contracts/core";
import type { AuthService } from "@/contracts/services";
import { href } from "@/lib/routes";
import {
  DEMO_ACCOUNTS,
  DEMO_CODE,
  DEMO_RECOVERY_CODE,
  DEMO_VERIFY_TOKEN,
  demoPassword,
  EXPIRED_RESET_TOKEN,
  EXPIRED_VERIFY_TOKEN,
} from "../fixtures/users";
import type { MockContext } from "../index";
import { RateLimiter } from "../rate-limit";
import { getStore, registerSeed, type Store } from "../store";

const MAX_FAILURES = 5;
const WINDOW_MS = 15 * 60_000;
const SCENARIO_RETRY_AFTER = 60;
const CODE_LOCK_MS = 15 * 60_000;
const CHALLENGE_MS = 10 * 60_000;
/** Pending sign-up steps, as long as the BFF keeps them (session PENDING_TTL_MS). */
const PENDING_MS = { verify_email: 60 * 60_000, role: 30 * 60_000 } as const;
type PendingPurpose = keyof typeof PENDING_MS;
const VERIFY_LINK_MS = 24 * 3_600_000;
const RESET_LINK_MS = 3_600_000;
const OUTBOX_MAX = 20;

const scrypt = promisify(scryptCb) as (pw: string, salt: Buffer, len: number, opts: { N: number }) => Promise<Buffer>;
// Mock cost: quick enough for tests, and every sign-in pays it once so timing does not tell accounts apart.
const SCRYPT = { N: 4096 } as const;

type Login = {
  email: string;
  phone: string;
  twofa: boolean;
  /** "salt:hash" (hex) for accounts with their own password; demo accounts use the demo password until reset. */
  passwordHash?: string;
  /** Social sign-up waiting for a role: no password, no sign-in by form. */
  needsRole?: boolean;
};

type Token = { userId: string; kind: "verify" | "reset"; expiresAt: number; usedAt: number | null };

/** What the mock "sent". /dev lists it, standing in for an inbox and a phone. */
export type OutboxEntry = {
  to: string;
  kind: "verify_email" | "reset_password" | "account_exists" | "sms_code";
  /** Site-relative link (emails with a link). */
  link?: string;
  text: string;
  at: string;
};

registerSeed("users", (s) => {
  const accounts = Object.values(DEMO_ACCOUNTS);
  s.data["users"] = new Map(accounts.map((a) => [a.user.id, structuredClone(a.user)]));
  s.data["users.logins"] = new Map<string, Login>(accounts.map((a) => [a.user.id, { email: a.email.toLowerCase(), phone: a.phone, twofa: a.twofa }]));
  // Real clock: MOCK_NOW freezes page dates, and a frozen clock would make a lockout permanent.
  s.data["users.limiter"] = new RateLimiter({ max: MAX_FAILURES, windowMs: WINDOW_MS, now: Date.now });
  s.data["users.codeLimiter"] = new RateLimiter({ max: MAX_FAILURES, windowMs: WINDOW_MS, lockMs: CODE_LOCK_MS, now: Date.now });
  s.data["users.challenges"] = new Map<string, { challenge: string; expiresAt: number }>();
  s.data["users.pending"] = new Map<string, { challenge: string; expiresAt: number }>();
  const engineer = DEMO_ACCOUNTS.engineer.user.id;
  s.data["users.tokens"] = new Map<string, Token>([
    [DEMO_VERIFY_TOKEN, { userId: engineer, kind: "verify", expiresAt: Number.MAX_SAFE_INTEGER, usedAt: null }],
    [EXPIRED_VERIFY_TOKEN, { userId: engineer, kind: "verify", expiresAt: 0, usedAt: null }],
    [EXPIRED_RESET_TOKEN, { userId: engineer, kind: "reset", expiresAt: 0, usedAt: null }],
  ]);
  s.data["users.outbox"] = [] as OutboxEntry[];
});

/** The stored users by id (shared, mutable). For mock services and tests only. */
export function usersInStore(s: Store): Map<string, CurrentUser> {
  return s.data["users"] as Map<string, CurrentUser>;
}

/** Messages the mock sent, oldest first (at most 20). For /dev and tests. */
export function outboxInStore(s: Store): OutboxEntry[] {
  return s.data["users.outbox"] as OutboxEntry[];
}

// Helpers live outside the class: every class method must be an AuthService method (see endpoints.test).

function storeLimiter(s: Store): RateLimiter {
  return s.data["users.limiter"] as RateLimiter;
}

function loginsInStore(s: Store): Map<string, Login> {
  return s.data["users.logins"] as Map<string, Login>;
}

function tokensInStore(s: Store): Map<string, Token> {
  return s.data["users.tokens"] as Map<string, Token>;
}

function challengesInStore(s: Store): Map<string, { challenge: string; expiresAt: number }> {
  return s.data["users.challenges"] as Map<string, { challenge: string; expiresAt: number }>;
}

function normalise(ident: unknown): string {
  return (typeof ident === "string" ? ident : "").trim().toLowerCase();
}

function findUserId(s: Store, ident: string): string | null {
  if (!ident) return null;
  for (const [id, login] of loginsInStore(s)) if (ident === login.email || ident === login.phone) return id;
  return null;
}

const hex = (bytes: number) => randomBytes(bytes).toString("hex");

function pendingInStore(s: Store): Map<string, { challenge: string; expiresAt: number }> {
  return s.data["users.pending"] as Map<string, { challenge: string; expiresAt: number }>;
}

/** A fresh challenge for one pending step of one account (replacing any earlier one). */
function issuePending(s: Store, purpose: PendingPurpose, userId: string, nowMs: number): string {
  const challenge = hex(24);
  pendingInStore(s).set(`${purpose}:${userId}`, { challenge, expiresAt: nowMs + PENDING_MS[purpose] });
  return challenge;
}

/** True when `challenge` is the live one for this step; compared in constant time. */
function pendingOk(s: Store, purpose: PendingPurpose, userId: string, challenge: unknown, nowMs: number): boolean {
  const held = pendingInStore(s).get(`${purpose}:${userId}`);
  return !!held && typeof challenge === "string" && held.expiresAt > nowMs && equal(Buffer.from(challenge), Buffer.from(held.challenge));
}
const urlToken = () => randomBytes(32).toString("base64url");

async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  return `${salt.toString("hex")}:${(await scrypt(password, salt, 32, SCRYPT)).toString("hex")}`;
}

const DUMMY_SALT = Buffer.alloc(16, 7);

function equal(a: Buffer, b: Buffer): boolean {
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Checks `given` for this login. Always runs one scrypt, so known and unknown accounts take as long. */
async function passwordOk(login: Login | undefined, given: unknown): Promise<boolean> {
  const pw = typeof given === "string" ? given : "";
  const [saltHex, hashHex] = login?.passwordHash?.split(":") ?? [];
  const derived = await scrypt(pw, saltHex ? Buffer.from(saltHex, "hex") : DUMMY_SALT, 32, SCRYPT);
  if (!login || login.needsRole || !pw) return false;
  if (hashHex) return equal(derived, Buffer.from(hashHex, "hex"));
  const expected = demoPassword(); // null outside mock mode: nobody signs in
  return expected !== null && equal(Buffer.from(pw), Buffer.from(expected));
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const letters = parts.length > 1 ? [parts[0]![0], parts.at(-1)![0]] : [parts[0]?.[0], parts[0]?.[1]];
  return letters.filter(Boolean).join("").toUpperCase();
}

function send(s: Store, entry: Omit<OutboxEntry, "at">, now: number): void {
  const box = outboxInStore(s);
  box.push({ ...entry, at: new Date(now).toISOString() });
  if (box.length > OUTBOX_MAX) box.splice(0, box.length - OUTBOX_MAX);
}

function issueToken(s: Store, userId: string, kind: Token["kind"], now: number): string {
  const token = urlToken();
  tokensInStore(s).set(token, { userId, kind, expiresAt: now + (kind === "verify" ? VERIFY_LINK_MS : RESET_LINK_MS), usedAt: null });
  return token;
}

function sendVerifyLink(s: Store, userId: string, now: number): void {
  const login = loginsInStore(s).get(userId);
  if (!login) return;
  const link = href("auth.verify_email", { token: issueToken(s, userId, "verify", now) });
  send(s, { to: login.email, kind: "verify_email", link, text: "Confirm your email address for Engineers Co." }, now);
}

/** A duplicate email or phone: the honest error for the caller, and a note to the account's owner. */
function inUse(s: Store, email: string, phone: string, now: number): FormState | null {
  const logins = [...loginsInStore(s).values()];
  const byEmail = logins.find((l) => l.email === email);
  const byPhone = logins.find((l) => l.phone === phone);
  const owner = byEmail ?? byPhone;
  if (!owner) return null;
  send(s, { to: owner.email, kind: "account_exists", text: "Someone tried to create an account with your details. If it was you, log in or reset your password." }, now);
  const field = byEmail ? "email" : "phone";
  return { status: "error", values: {}, errors: { [field]: [`An account already uses this ${field === "email" ? "email address" : "phone number"}.`] }, formErrors: [] };
}

function addUser(s: Store, user: CurrentUser, login: Login): void {
  usersInStore(s).set(user.id, user);
  loginsInStore(s).set(user.id, login);
}

function blankUser(id: string, name: string, role: CurrentUser["role"]): CurrentUser {
  return {
    id,
    name,
    initials: initials(name),
    avatarUrl: null,
    role,
    emailVerified: false,
    phoneVerified: false,
    company: null,
    companyRole: null,
    plan: "free",
    permissions: [],
    unreadNotifications: 0,
    unreadMessages: 0,
  };
}

/**
 * Mock stand-in for a social provider's callback: a new account with a verified email, no password
 * and no role yet (A06 asks for it). Returns its id and the challenge completeSocialSignup needs,
 * issued on the mock clock (`nowMs`). Used by the mock-only /oauth route through /dev services.
 */
export function createSocialUser(provider: string, nowMs: number): { userId: string; challenge: string } {
  const s = getStore();
  const id = `u-social-${hex(6)}`;
  const name = provider === "linkedin" ? "LinkedIn member" : "Google user";
  addUser(s, { ...blankUser(id, name, "engineer"), emailVerified: true }, { email: `${id}@social.example.com`, phone: "", twofa: false, needsRole: true });
  return { userId: id, challenge: issuePending(s, "role", id, nowMs) };
}

/** Demo sign-in. Every demo account shares one dev-only password, accepted only in mock mode. */
export class MockAuthService implements AuthService {
  constructor(
    protected readonly ctx: MockContext,
    private readonly opts: { limiter?: RateLimiter; codeLimiter?: RateLimiter } = {},
  ) {}

  private get nowMs(): number {
    return this.ctx.now().getTime();
  }

  private get codeLimiter(): RateLimiter {
    return this.opts.codeLimiter ?? (getStore().data["users.codeLimiter"] as RateLimiter);
  }

  async authenticate(identifier: string, password: string): Promise<AuthResult> {
    if (this.ctx.flags.has("rate_limited")) return { status: "rate_limited", retryAfter: SCENARIO_RETRY_AFTER };
    const key = normalise(identifier);
    const limiter = this.opts.limiter ?? storeLimiter(getStore());
    const state = limiter.check(key);
    if (state.limited) return { status: "rate_limited", retryAfter: state.retryAfter };
    const s = getStore();
    const userId = findUserId(s, key);
    const login = userId ? loginsInStore(s).get(userId) : undefined;
    if (!userId || !(await passwordOk(login, password))) {
      limiter.hit(key);
      return { status: "invalid" };
    }
    limiter.reset(key);
    if (login?.twofa || this.ctx.flags.has("twofa")) {
      const challenge = hex(24);
      challengesInStore(s).set(userId, { challenge, expiresAt: this.nowMs + CHALLENGE_MS });
      return { status: "needs_2fa", userId, challenge };
    }
    return { status: "ok", userId, sessionToken: hex(24) };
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

  async registerEngineer(values: RegisterEngineerInput): Promise<{ userId: string; challenge: string } | FormState> {
    const passwordHash = await hashPassword(values.password); // first, so duplicates take as long
    const s = getStore();
    const email = normalise(values.email);
    const dup = inUse(s, email, values.phone, this.nowMs);
    if (dup) return dup;
    const id = `u-eng-${hex(6)}`;
    addUser(s, blankUser(id, values.name, "engineer"), { email, phone: values.phone, twofa: false, passwordHash });
    sendVerifyLink(s, id, this.nowMs);
    return { userId: id, challenge: issuePending(s, "verify_email", id, this.nowMs) };
  }

  async registerEmployer(values: RegisterEmployerInput): Promise<{ userId: string; challenge: string } | FormState> {
    const passwordHash = await hashPassword(values.password);
    const s = getStore();
    const email = normalise(values.email);
    const dup = inUse(s, email, values.phone, this.nowMs);
    if (dup) return dup;
    const id = `u-emp-${hex(6)}`;
    const company = { id: `c-${hex(6)}`, name: values.companyName, verified: false, plan: "free", capabilities: [] };
    addUser(s, { ...blankUser(id, values.contactName, "employer"), company, companyRole: "owner" }, { email, phone: values.phone, twofa: false, passwordHash });
    sendVerifyLink(s, id, this.nowMs);
    return { userId: id, challenge: issuePending(s, "verify_email", id, this.nowMs) };
  }

  async verifyTotp(userId: string, code: string, challenge: string | null): Promise<TotpResult | null> {
    const s = getStore();
    const key = `totp:${userId}`;
    if (this.codeLimiter.check(key).limited) return null;
    const held = challengesInStore(s).get(userId);
    const challengeOk = !!held && typeof challenge === "string" && held.expiresAt > this.nowMs && equal(Buffer.from(challenge), Buffer.from(held.challenge));
    const given = typeof code === "string" ? code.trim().toUpperCase() : "";
    const codeOk = given === DEMO_CODE || given === DEMO_RECOVERY_CODE;
    if (!challengeOk) return null; // not a guess at the code: the password step must come first
    if (!codeOk) {
      this.codeLimiter.hit(key);
      return null;
    }
    this.codeLimiter.reset(key);
    challengesInStore(s).delete(userId);
    return { sessionToken: hex(24) };
  }

  async verifyEmail(token: string): Promise<VerifyEmailResult> {
    const s = getStore();
    const t = typeof token === "string" ? tokensInStore(s).get(token) : undefined;
    if (!t || t.kind !== "verify") return "invalid";
    if (t.expiresAt <= this.nowMs) return "expired";
    const user = usersInStore(s).get(t.userId);
    if (!user) return "invalid";
    user.emailVerified = true;
    t.usedAt ??= this.nowMs;
    return "ok";
  }

  /** `challenge` null: the caller is the signed-in owner (the BFF checked the session). */
  async resendEmail(userId: string, challenge: string | null): Promise<void> {
    const s = getStore();
    if (challenge !== null && !pendingOk(s, "verify_email", userId, challenge, this.nowMs)) return;
    const user = usersInStore(s).get(userId);
    if (!user || user.emailVerified) return;
    sendVerifyLink(s, userId, this.nowMs);
  }

  async sendPhoneOtp(userId: string): Promise<void> {
    const s = getStore();
    const login = loginsInStore(s).get(userId);
    if (!login?.phone) return;
    send(s, { to: login.phone, kind: "sms_code", text: `Your Engineers Co code is ${DEMO_CODE}. It works for 10 minutes.` }, this.nowMs);
  }

  async verifyPhone(userId: string, code: string): Promise<boolean> {
    const key = `phone:${userId}`;
    if (this.codeLimiter.check(key).limited) return false;
    const user = usersInStore(getStore()).get(userId);
    if (!user) return false;
    if ((typeof code === "string" ? code.trim() : "") !== DEMO_CODE) {
      this.codeLimiter.hit(key);
      return false;
    }
    this.codeLimiter.reset(key);
    user.phoneVerified = true;
    return true;
  }

  async requestPasswordReset(identifier: string): Promise<void> {
    const s = getStore();
    const userId = findUserId(s, normalise(identifier));
    const login = userId ? loginsInStore(s).get(userId) : undefined;
    if (!userId || !login || login.needsRole) return;
    const link = href("auth.reset", { token: issueToken(s, userId, "reset", this.nowMs) });
    send(s, { to: login.email, kind: "reset_password", link, text: "Reset your Engineers Co password. The link works for 1 hour." }, this.nowMs);
  }

  async resetPassword(token: string, password: string): Promise<boolean> {
    const s = getStore();
    const t = typeof token === "string" ? tokensInStore(s).get(token) : undefined;
    if (!t || t.kind !== "reset" || t.usedAt !== null || t.expiresAt <= this.nowMs) return false;
    const login = loginsInStore(s).get(t.userId);
    if (!login) return false;
    t.usedAt = this.nowMs;
    login.passwordHash = await hashPassword(password);
    (this.opts.limiter ?? storeLimiter(s)).reset(login.email);
    return true;
  }

  async completeSocialSignup(userId: string, role: SignupRole, challenge: string): Promise<boolean> {
    const s = getStore();
    if (!pendingOk(s, "role", userId, challenge, this.nowMs)) return false;
    const login = loginsInStore(s).get(userId);
    const user = usersInStore(s).get(userId);
    if (!login?.needsRole || !user) return false;
    pendingInStore(s).delete(`role:${userId}`);
    user.role = role;
    user.companyRole = role === "employer" ? "owner" : null;
    login.needsRole = false;
    return true;
  }
}
