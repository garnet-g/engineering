// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mockCookies, redirectTarget, setMockCookies, setMockHeaders } from "../../../test/next-mocks";
import { sealSession, sessionCookieFor } from "../../../test/session";
import { idleForm, type FormState } from "@/contracts/core";
import { resetPublicActionLimits } from "@/lib/auth/guards";
import { resetCooldowns } from "@/lib/auth/cooldown";
import { readSession, SESSION_COOKIE, type SessionData } from "@/lib/auth/session";
import { DEMO_ACCOUNTS, DEMO_CODE, DEMO_PASSWORD, EXPIRED_RESET_TOKEN } from "@/mock/fixtures/users";
import { createSocialUser, MockAuthService, outboxInStore, usersInStore } from "@/mock/services/auth";
import { mockNow } from "@/mock/clock";
import { getStore, resetStore } from "@/mock/store";
import {
  completeAction,
  forgotAction,
  loginAction,
  registerEmployerAction,
  registerEngineerAction,
  resendAction,
  resetAction,
  twoFactorAction,
  verifyPhoneAction,
} from "./actions";

const HEADERS = { host: "localhost:3000", "next-action": "x", referer: "http://localhost:3000/login" };

function form(fields: Record<string, string>): FormData {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.append(k, v);
  return fd;
}

const session = (): Promise<SessionData> => readSession(mockCookies()[SESSION_COOKIE]);
const eng = DEMO_ACCOUNTS.engineer;
const admin = DEMO_ACCOUNTS.admin;
const login = (fields: Record<string, string>) => loginAction(idleForm(), form(fields));

/** Run an action that should redirect; fail loudly with its FormState if it did not. */
async function redirected(fn: () => Promise<FormState>): Promise<string> {
  let state: FormState | undefined;
  const target = await redirectTarget(async () => {
    state = await fn();
  });
  if (target === null) throw new Error(`expected a redirect, got ${JSON.stringify(state)}`);
  return target;
}

beforeEach(() => {
  vi.stubEnv("SERVICES", "mock");
  vi.stubEnv("AUTH_TIMING_FLOOR_MS", "0");
  resetStore();
  resetPublicActionLimits();
  resetCooldowns();
  setMockCookies({});
  setMockHeaders(HEADERS);
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

describe("loginAction", () => {
  it("login redirects to safe next or dashboard", async () => {
    expect(await redirected(() => login({ identifier: eng.email, password: DEMO_PASSWORD, next: "/jobs?q=civil" }))).toBe("/jobs?q=civil");
    expect((await session()).userId).toBe(eng.user.id);
    expect(await redirected(() => login({ identifier: DEMO_ACCOUNTS.employer_owner.email, password: DEMO_PASSWORD }))).toBe("/employer");
  });

  it.each(["//evil.com", "https://evil.com", "/\\evil.com", "javascript:alert(1)", "/%2F%2Fevil.com", "/%0d%0aSet-Cookie:x", `/${"a".repeat(2049)}`, ""])(
    "a hostile next %j falls back to the role dashboard",
    async (next) => {
      expect(await redirected(() => login({ identifier: eng.email, password: DEMO_PASSWORD, next }))).toBe("/me");
    },
  );

  it("wrong password shows generic message only", async () => {
    for (const [identifier, password] of [
      [eng.email, "wrong password"],
      ["nobody@example.com", DEMO_PASSWORD],
    ]) {
      const r = await login({ identifier: identifier!, password: password!, next: "/me/saved" });
      expect(r.status).toBe("error");
      expect(r.formErrors).toEqual(["Incorrect email or password"]);
      expect(r.errors).toEqual({});
      expect(r.values).toEqual({ identifier, next: "/me/saved" });
    }
    expect(mockCookies()).not.toHaveProperty(SESSION_COOKIE);
  });

  it("never sends the password back", async () => {
    for (const fields of [
      { identifier: eng.email, password: "wrong password" },
      { identifier: "", password: "secret-typed" },
    ]) {
      const r = await login(fields);
      expect(JSON.stringify(r)).not.toContain(fields.password);
    }
  });

  it("empty fields get field errors", async () => {
    const r = await login({ identifier: " ", password: "" });
    expect(Object.keys(r.errors).sort()).toEqual(["identifier", "password"]);
  });

  it("login rotates session id", async () => {
    const planted = await sealSession({ sid: "attacker-chosen", csrf: "c0", userId: undefined });
    setMockCookies({ [SESSION_COOKIE]: planted });
    await redirected(() => login({ identifier: eng.email, password: DEMO_PASSWORD }));
    const s = await session();
    expect(s.sid).toMatch(/^[0-9a-f]{48}$/);
    expect(s.sid).not.toBe("attacker-chosen");
    expect(s.csrf).not.toBe("c0");
  });

  it("twofa scenario keeps user unauthenticated until code", async () => {
    setMockCookies({ dev_scenario: "twofa" });
    expect(await redirected(() => login({ identifier: eng.email, password: DEMO_PASSWORD, next: "/me/alerts" }))).toBe("/login/2fa");
    const pending = await session();
    expect(pending).toMatchObject({ pending: "2fa", pendingUserId: eng.user.id, pendingNext: "/me/alerts" });
    expect(pending.userId).toBeUndefined();
    expect(pending.sid).toBeUndefined();

    setMockHeaders({ ...HEADERS, referer: "http://localhost:3000/login/2fa" });
    const wrong = await twoFactorAction(idleForm(), form({ code: "000000" }));
    expect(wrong.formErrors[0]).toMatch(/code/i);
    expect((await session()).userId).toBeUndefined();

    expect(await redirected(() => twoFactorAction(idleForm(), form({ code: DEMO_CODE })))).toBe("/me/alerts");
    const full = await session();
    expect(full.userId).toBe(eng.user.id);
    expect(full.pending).toBeUndefined();
    expect(full.pendingUserId).toBeUndefined();
    expect(full.csrf).not.toBe(pending.csrf); // rotated again on the pending-to-full step
  });

  it("rate_limited scenario shows wait time", async () => {
    setMockCookies({ dev_scenario: "rate_limited" });
    const r = await login({ identifier: eng.email, password: DEMO_PASSWORD });
    expect(r.formErrors).toEqual(["Too many attempts. Try again in 1 minute."]);
    expect(mockCookies()).not.toHaveProperty(SESSION_COOKIE);
  });

  it("the sixth wrong password for one account is rate limited with the wait in minutes", async () => {
    for (let i = 0; i < 5; i++) await login({ identifier: eng.email, password: `wrong-${i}` });
    expect((await login({ identifier: eng.email, password: DEMO_PASSWORD })).formErrors).toEqual(["Too many attempts. Try again in 1 minute."]);
  });

  it("calls publicActionGuard first: too many tries from one client are refused before the service is asked", async () => {
    const auth = vi.spyOn(MockAuthService.prototype, "authenticate");
    vi.stubEnv("TRUSTED_PROXY_HOPS", "1");
    setMockHeaders({ ...HEADERS, "x-forwarded-for": "203.0.113.9" });
    for (let i = 0; i < 30; i++) await login({ identifier: `nobody${i}@example.com`, password: "x" });
    const r = await login({ identifier: eng.email, password: DEMO_PASSWORD });
    expect(r.formErrors[0]).toMatch(/^Too many attempts\. Try again in \d+ minutes?\.$/);
    expect(auth).toHaveBeenCalledTimes(30);
  });

  it("without a trusted client address, logins are not refused by one shared bucket", async () => {
    // TRUSTED_PROXY_HOPS is unset: every visitor would share "unknown", so one attacker could lock everyone out.
    const auth = vi.spyOn(MockAuthService.prototype, "authenticate");
    for (let i = 0; i < 35; i++) {
      const r = await login({ identifier: `nobody${i}@example.com`, password: "x" });
      expect(r.formErrors).toEqual(["Incorrect email or password"]);
    }
    expect(auth).toHaveBeenCalledTimes(35);
    expect(await redirected(() => login({ identifier: eng.email, password: DEMO_PASSWORD }))).toBe("/me");
  });

  it("a failing backend is a calm form error", async () => {
    setMockCookies({ dev_scenario: "server_error" });
    const r = await login({ identifier: eng.email, password: DEMO_PASSWORD });
    expect(r.formErrors[0]).toMatch(/could not sign you in/i);
  });

  it("an admin is never signed in without the second factor", async () => {
    expect(await redirected(() => login({ identifier: admin.email, password: DEMO_PASSWORD, next: "/admin/users" }))).toBe("/login/2fa");
    vi.spyOn(MockAuthService.prototype, "authenticate").mockResolvedValue({ status: "ok", userId: admin.user.id, sessionToken: "s" });
    const r = await login({ identifier: admin.email, password: DEMO_PASSWORD });
    expect(r.status).toBe("error");
    expect((await session()).userId).toBeUndefined();
  });

  it("failures and successes take at least the timing floor", async () => {
    vi.stubEnv("AUTH_TIMING_FLOOR_MS", "120");
    for (const fields of [
      { identifier: "nobody@example.com", password: "x" },
      { identifier: eng.email, password: "wrong" },
    ]) {
      const t0 = performance.now();
      await login(fields);
      expect(performance.now() - t0).toBeGreaterThanOrEqual(115);
    }
  });
});

describe("twoFactorAction", () => {
  async function pendingAdmin() {
    await redirected(() => login({ identifier: admin.email, password: DEMO_PASSWORD, next: "/admin/audit-log" }));
  }

  it("without a pending sign-in goes back to the login page", async () => {
    expect(await redirected(() => twoFactorAction(idleForm(), form({ code: DEMO_CODE })))).toBe("/login");
  });

  it("a pending sign-in older than 10 minutes is over", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-14T09:00:00Z"));
    await pendingAdmin();
    vi.setSystemTime(new Date("2026-12-14T09:10:00Z"));
    expect(await redirected(() => twoFactorAction(idleForm(), form({ code: DEMO_CODE })))).toBe("/login?expired=1");
  });

  it("a malformed code is a field error and does not reach the service", async () => {
    await pendingAdmin();
    const verify = vi.spyOn(MockAuthService.prototype, "verifyTotp");
    const r = await twoFactorAction(idleForm(), form({ code: "12ab" }));
    expect(r.errors).toHaveProperty("code");
    expect(verify).not.toHaveBeenCalled();
  });

  it("five wrong codes end the pending sign-in (a 6-digit code cannot be brute forced)", async () => {
    await pendingAdmin();
    for (let i = 0; i < 4; i++) expect((await twoFactorAction(idleForm(), form({ code: `11111${i}` }))).status).toBe("error");
    expect(await redirected(() => twoFactorAction(idleForm(), form({ code: "111119" })))).toBe("/login?expired=1");
    expect(mockCookies()).not.toHaveProperty(SESSION_COOKIE);
  });

  it("a replayed pending cookie does not reset the count: the service lock still holds", async () => {
    await pendingAdmin();
    const cookie = mockCookies()[SESSION_COOKIE]!;
    for (let i = 0; i < 5; i++) {
      setMockCookies({ [SESSION_COOKIE]: cookie });
      await redirectTarget(() => twoFactorAction(idleForm(), form({ code: `22222${i}` })));
    }
    setMockCookies({ [SESSION_COOKIE]: cookie });
    const r = await twoFactorAction(idleForm(), form({ code: DEMO_CODE }));
    expect(r.status).toBe("error");
    expect((await session()).userId).toBeUndefined();
  });

  it("goes to the stored next, else the dashboard", async () => {
    await pendingAdmin();
    expect(await redirected(() => twoFactorAction(idleForm(), form({ code: DEMO_CODE })))).toBe("/admin/audit-log");
    await redirected(() => login({ identifier: admin.email, password: DEMO_PASSWORD }));
    expect(await redirected(() => twoFactorAction(idleForm(), form({ code: DEMO_CODE })))).toBe("/admin");
  });

  it("is rate limited per client", async () => {
    await pendingAdmin();
    vi.stubEnv("TRUSTED_PROXY_HOPS", "1");
    setMockHeaders({ ...HEADERS, "x-forwarded-for": "203.0.113.10" });
    const verify = vi.spyOn(MockAuthService.prototype, "verifyTotp").mockResolvedValue(null);
    for (let i = 0; i < 20; i++) {
      await redirectTarget(() => twoFactorAction(idleForm(), form({ code: "123456" })));
      // keep the pending sign-in alive across the loop
      if (!mockCookies()[SESSION_COOKIE]) await pendingAdmin();
    }
    const calls = verify.mock.calls.length;
    const r = await twoFactorAction(idleForm(), form({ code: "123456" }));
    expect(r.formErrors[0]).toMatch(/^Too many attempts/);
    expect(verify.mock.calls.length).toBe(calls);
  });
});

const ENGINEER = { name: "Amani Odhiambo", email: "amani@example.com", phone: "+254 711 222 333", discipline: "civil", password: "a long password", terms: "1" };
const EMPLOYER = {
  contactName: "Zawadi Mutua",
  email: "zawadi@kilele.example.com",
  phone: "0722333444",
  companyName: "Kilele Works",
  registrationNumber: "PVT-2026-0042",
  password: "another long password",
  terms: "1",
};

describe("registerEngineerAction / registerEmployerAction", () => {
  it("creates the account, does not sign in, and shows the check-your-email page", async () => {
    expect(await redirected(() => registerEngineerAction(idleForm(), form(ENGINEER)))).toBe("/verify/email");
    const s = await session();
    expect(s).toMatchObject({ pending: "verify_email", pendingUserId: expect.stringMatching(/^u-eng-/) });
    expect(s.userId).toBeUndefined();
    expect(usersInStore(getStore()).get(s.pendingUserId!)).toMatchObject({ name: "Amani Odhiambo", emailVerified: false });
    expect(await redirected(() => registerEmployerAction(idleForm(), form(EMPLOYER)))).toBe("/verify/email");
  });

  it("register short password error", async () => {
    const r = await registerEngineerAction(idleForm(), form({ ...ENGINEER, password: "short" }));
    expect(r.errors.password).toEqual(["Use at least 8 characters."]);
    expect(JSON.stringify(r)).not.toContain("short\"");
    expect(r.values).not.toHaveProperty("password");
    expect(r.values).toMatchObject({ name: ENGINEER.name, email: ENGINEER.email });
  });

  it("checks every field and the terms", async () => {
    const r = await registerEmployerAction(idleForm(), form({ contactName: "", email: "x", phone: "12", companyName: "", registrationNumber: "", password: "", terms: "" }));
    expect(Object.keys(r.errors).sort()).toEqual(["companyName", "contactName", "email", "password", "phone", "registrationNumber", "terms"]);
    const bad = await registerEngineerAction(idleForm(), form({ ...ENGINEER, discipline: "astrology" }));
    expect(Object.keys(bad.errors)).toEqual(["discipline"]);
  });

  it("register duplicate email error is never shown: the visitor sees exactly what a new sign-up sees", async () => {
    const register = vi.spyOn(MockAuthService.prototype, "registerEngineer");
    const fresh = await redirected(() => registerEngineerAction(idleForm(), form(ENGINEER)));
    const dupe = await redirected(() => registerEngineerAction(idleForm(), form({ ...ENGINEER, email: eng.email.toUpperCase() })));
    const dupPhone = await redirected(() => registerEngineerAction(idleForm(), form({ ...ENGINEER, email: "new@example.com", phone: eng.phone })));
    expect([fresh, dupe, dupPhone]).toEqual(["/verify/email", "/verify/email", "/verify/email"]);
    // The service did report the duplicates; the action hid them.
    const results = await Promise.all(register.mock.results.map((r) => r.value));
    expect(results.filter((r) => "status" in r)).toHaveLength(2);
    const s = await session();
    expect(s.pending).toBe("verify_email");
    expect(s.pendingUserId).toBeUndefined(); // nothing to resend for: the owner was told instead
  });

  it("a filled honeypot looks like a sign-up and creates nothing", async () => {
    const before = usersInStore(getStore()).size;
    expect(await redirected(() => registerEngineerAction(idleForm(), form({ ...ENGINEER, hp_field: "http://spam.example" })))).toBe("/verify/email");
    expect(usersInStore(getStore()).size).toBe(before);
  });

  it("sign-ups are rate limited per client", async () => {
    vi.stubEnv("TRUSTED_PROXY_HOPS", "1");
    setMockHeaders({ ...HEADERS, "x-forwarded-for": "203.0.113.11" });
    for (let i = 0; i < 10; i++) await redirectTarget(() => registerEngineerAction(idleForm(), form({ ...ENGINEER, email: `n${i}@example.com`, phone: `+2547000001${String(i).padStart(2, "0")}` })));
    const r = await registerEngineerAction(idleForm(), form({ ...ENGINEER, email: "late@example.com" }));
    expect(r.formErrors[0]).toMatch(/^Too many sign-ups/);
  });
});

describe("per-identifier sign-up limit", () => {
  it("a 4th sign-up for one email or phone within an hour is quietly limited: the same page, nothing created", async () => {
    const register = vi.spyOn(MockAuthService.prototype, "registerEngineer");
    const phones = ["+254700000101", "+254700000102", "+254700000103", "+254700000104"];
    for (let i = 0; i < 3; i++) expect(await redirected(() => registerEngineerAction(idleForm(), form({ ...ENGINEER, phone: phones[i]! })))).toBe("/verify/email");
    const before = usersInStore(getStore()).size;
    expect(await redirected(() => registerEngineerAction(idleForm(), form({ ...ENGINEER, email: " AMANI@example.com", phone: phones[3]! })))).toBe("/verify/email");
    expect(register).toHaveBeenCalledTimes(3);
    expect(usersInStore(getStore()).size).toBe(before);
    expect((await session()).pendingUserId).toBeUndefined();
    // The same number written three ways is one phone number.
    for (const [i, phone] of ["0733 444 555", "+254733444555", "254-733-444-555"].entries()) {
      await redirected(() => registerEngineerAction(idleForm(), form({ ...ENGINEER, email: `p${i}@example.com`, phone })));
    }
    await redirected(() => registerEngineerAction(idleForm(), form({ ...ENGINEER, email: "p9@example.com", phone: "+254 733 444 555" })));
    expect(register).toHaveBeenCalledTimes(6);
  });

  it("in-use errors on email and phone are always stripped; other errors stay", async () => {
    vi.spyOn(MockAuthService.prototype, "registerEngineer").mockResolvedValueOnce({
      status: "error",
      values: {},
      errors: { email: ["That email address is already in use."], phone: ["That phone number is already in use."], name: ["Enter your full name."] },
      formErrors: [],
    });
    const r = await registerEngineerAction(idleForm(), form(ENGINEER));
    expect(r.errors).toEqual({ name: ["Enter your full name."] });
    expect(JSON.stringify(r)).not.toMatch(/in use/);
  });
});

describe("resendAction", () => {
  it("resends the link for the visitor who just signed up, once a minute", async () => {
    await redirected(() => registerEngineerAction(idleForm(), form(ENGINEER)));
    const count = () => outboxInStore(getStore()).filter((m) => m.kind === "verify_email").length;
    expect(count()).toBe(1);
    expect((await resendAction(idleForm(), form({ channel: "email" }))).status).toBe("ok");
    expect(count()).toBe(2);
    const again = await resendAction(idleForm(), form({ channel: "email" }));
    expect(again.formErrors[0]).toMatch(/^Wait \d+ seconds? before asking again\.$/);
    expect(count()).toBe(2);
  });

  it("at most 3 resends per account in 10 minutes; past that the same answer and nothing sent", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    await redirected(() => registerEngineerAction(idleForm(), form(ENGINEER)));
    const count = () => outboxInStore(getStore()).filter((m) => m.kind === "verify_email").length;
    const answers: FormState[] = [];
    for (let i = 0; i < 4; i++) {
      vi.setSystemTime(Date.now() + 61_000); // past the once-a-minute cooldown
      answers.push(await resendAction(idleForm(), form({ channel: "email" })));
    }
    expect(count()).toBe(4); // the sign-up mail and 3 resends
    expect(answers.map((a) => [a.status, a.message])).toEqual(Array(4).fill(["ok", answers[0]!.message]));
    vi.setSystemTime(Date.now() + 10 * 60_000);
    await resendAction(idleForm(), form({ channel: "email" }));
    expect(count()).toBe(5);
  });

  it("an anonymous resend is bound to the sign-up challenge: a pending step without one sends nothing", async () => {
    const { startPending } = await import("@/lib/auth/session");
    const resend = vi.spyOn(MockAuthService.prototype, "resendEmail");
    await redirected(() => registerEngineerAction(idleForm(), form(ENGINEER)));
    const { pendingUserId, pendingToken } = await session();
    expect(pendingToken).toMatch(/^[0-9a-f]{48}$/);
    await resendAction(idleForm(), form({ channel: "email" }));
    expect(resend).toHaveBeenLastCalledWith(pendingUserId, pendingToken);
    resetCooldowns();
    await startPending("verify_email", { userId: pendingUserId }); // a forged step with a bare user id
    expect((await resendAction(idleForm(), form({ channel: "email" }))).status).toBe("ok");
    expect(resend).toHaveBeenCalledTimes(1);
  });

  it("a duplicate sign-up's resend says the same and sends nothing", async () => {
    await redirected(() => registerEngineerAction(idleForm(), form({ ...ENGINEER, email: eng.email })));
    const before = outboxInStore(getStore()).length;
    const r = await resendAction(idleForm(), form({ channel: "email" }));
    expect(r.status).toBe("ok");
    expect(outboxInStore(getStore()).length).toBe(before);
  });

  it("texts a phone code to a signed-in user; anonymous phone resend goes to login", async () => {
    expect(await redirected(() => resendAction(idleForm(), form({ channel: "phone" })))).toMatch(/^\/login\?next=/);
    setMockCookies((await sessionCookieFor("engineer")).jar);
    expect((await resendAction(idleForm(), form({ channel: "phone" }))).status).toBe("ok");
    expect(outboxInStore(getStore()).at(-1)).toMatchObject({ kind: "sms_code", to: eng.phone });
  });
});

describe("verifyPhoneAction", () => {
  it("needs a signed-in user", async () => {
    expect(await redirected(() => verifyPhoneAction(idleForm(), form({ code: DEMO_CODE })))).toMatch(/^\/login\?next=/);
  });

  it("a right code verifies the phone and moves on; a wrong one is an error", async () => {
    usersInStore(getStore()).get(eng.user.id)!.phoneVerified = false;
    setMockCookies((await sessionCookieFor("engineer")).jar);
    expect((await verifyPhoneAction(idleForm(), form({ code: "135790" }))).formErrors[0]).toMatch(/code/i);
    expect(await redirected(() => verifyPhoneAction(idleForm(), form({ code: DEMO_CODE })))).toBe("/me/profile");
    expect(usersInStore(getStore()).get(eng.user.id)!.phoneVerified).toBe(true);
  });
});

describe("forgotAction / resetAction", () => {
  const NEUTRAL = "If an account uses that email address or phone number, we have sent it a link to reset the password. The link works for 1 hour.";

  it("gives one neutral answer whether or not the account exists", async () => {
    const known = await forgotAction(idleForm(), form({ identifier: eng.email }));
    const unknown = await forgotAction(idleForm(), form({ identifier: "nobody@example.com" }));
    expect(known).toEqual(unknown);
    expect(known).toEqual({ status: "ok", values: {}, errors: {}, formErrors: [], message: NEUTRAL });
    expect(outboxInStore(getStore()).filter((m) => m.kind === "reset_password")).toHaveLength(1);
  });

  it("with no client address, a 6th request for one identifier within an hour is quietly limited with the same answer", async () => {
    const reset = vi.spyOn(MockAuthService.prototype, "requestPasswordReset");
    const answers: FormState[] = [];
    for (const identifier of [eng.email, eng.email.toUpperCase(), ` ${eng.email} `, eng.email, eng.email, eng.email]) answers.push(await forgotAction(idleForm(), form({ identifier })));
    expect(answers.every((a) => JSON.stringify(a) === JSON.stringify(answers[0]))).toBe(true);
    expect(answers[5]).toEqual({ status: "ok", values: {}, errors: {}, formErrors: [], message: NEUTRAL });
    expect(reset).toHaveBeenCalledTimes(5);
    expect(outboxInStore(getStore()).filter((m) => m.kind === "reset_password")).toHaveLength(5);
    await forgotAction(idleForm(), form({ identifier: "someone.else@example.com" }));
    expect(reset).toHaveBeenCalledTimes(6);
  });

  it("with a client address: 3 an hour per identifier and address, so an attacker using up a victim's quota never blocks the victim", async () => {
    const reset = vi.spyOn(MockAuthService.prototype, "requestPasswordReset");
    vi.stubEnv("TRUSTED_PROXY_HOPS", "1");
    setMockHeaders({ ...HEADERS, "x-forwarded-for": "198.51.100.66" });
    const attacker: FormState[] = [];
    for (let i = 0; i < 4; i++) attacker.push(await forgotAction(idleForm(), form({ identifier: eng.email })));
    expect(attacker[3]).toEqual(attacker[0]); // neutral even when limited
    expect(reset).toHaveBeenCalledTimes(3);
    setMockHeaders({ ...HEADERS, "x-forwarded-for": "203.0.113.20" });
    expect(await forgotAction(idleForm(), form({ identifier: eng.email }))).toEqual(attacker[0]);
    expect(reset).toHaveBeenCalledTimes(4);
    expect(outboxInStore(getStore()).filter((m) => m.kind === "reset_password")).toHaveLength(4);
  });

  it("reset with a good link sets the password, ends any session and goes to login", async () => {
    setMockCookies((await sessionCookieFor("engineer")).jar);
    await forgotAction(idleForm(), form({ identifier: eng.email }));
    const token = outboxInStore(getStore()).at(-1)!.link!.split("/").pop()!;
    expect(await redirected(() => resetAction(idleForm(), form({ token, password: "fresh password 1", confirm: "fresh password 1" })))).toBe("/login?reset=1");
    expect(mockCookies()).not.toHaveProperty(SESSION_COOKIE);
    expect(await redirected(() => login({ identifier: eng.email, password: "fresh password 1" }))).toBe("/me");
  });

  it("an expired, used or made-up link gets one neutral error, and the token is never echoed", async () => {
    for (const token of [EXPIRED_RESET_TOKEN, "made-up-token-0000000000000000", "<script>", ""]) {
      const r = await resetAction(idleForm(), form({ token, password: "fresh password 1", confirm: "fresh password 1" }));
      expect(r.formErrors).toEqual(["This reset link has expired or is not valid. Ask for a new one."]);
      if (token) expect(JSON.stringify(r)).not.toContain(token);
      expect(JSON.stringify(r)).not.toContain("fresh password 1");
    }
  });

  it("checks the new password and the confirmation", async () => {
    const short = await resetAction(idleForm(), form({ token: EXPIRED_RESET_TOKEN, password: "short", confirm: "short" }));
    expect(short.errors.password).toEqual(["Use at least 8 characters."]);
    const differ = await resetAction(idleForm(), form({ token: EXPIRED_RESET_TOKEN, password: "long enough 1", confirm: "long enough 2" }));
    expect(differ.errors.confirm).toEqual(["The two passwords do not match."]);
  });
});

describe("completeAction (social sign-up)", () => {
  it("oauth new user lands on /register/complete, then chooses a role and is signed in", async () => {
    const { startPending } = await import("@/lib/auth/session");
    const { userId: id, challenge } = createSocialUser("google", mockNow().getTime());
    await startPending("role", { userId: id, token: challenge, next: "/jobs" });
    const r = await completeAction(idleForm(), form({ role: "employer" }));
    expect(r.errors).toHaveProperty("terms");
    expect(await redirected(() => completeAction(idleForm(), form({ role: "employer", terms: "1" })))).toBe("/jobs");
    expect((await session()).userId).toBe(id);
    expect(usersInStore(getStore()).get(id)!.role).toBe("employer");
  });

  it("a pending step with a wrong challenge changes nothing and signs no one in", async () => {
    const { startPending } = await import("@/lib/auth/session");
    const { userId: id } = createSocialUser("google", mockNow().getTime());
    await startPending("role", { userId: id, token: "f".repeat(48) });
    const r = await completeAction(idleForm(), form({ role: "employer", terms: "1" }));
    expect(r.formErrors[0]).toMatch(/expired/);
    expect((await session()).userId).toBeUndefined();
    expect(usersInStore(getStore()).get(id)!.role).toBe("engineer");
  });

  it("without a pending social sign-up goes to /register", async () => {
    expect(await redirected(() => completeAction(idleForm(), form({ role: "engineer", terms: "1" })))).toBe("/register");
  });
});
