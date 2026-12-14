// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { FormState } from "@/contracts/core";
import type { RegisterEmployerInput, RegisterEngineerInput } from "@/contracts/auth";
import type { ScenarioFlag } from "../scenarios";
import { DEMO_ACCOUNTS, DEMO_CODE, DEMO_PASSWORD, DEMO_RECOVERY_CODE, DEMO_VERIFY_TOKEN, EXPIRED_RESET_TOKEN, EXPIRED_VERIFY_TOKEN } from "../fixtures/users";
import { RateLimiter } from "../rate-limit";
import { getStore, resetStore } from "../store";
import { createSocialUser, MockAuthService, outboxInStore, usersInStore } from "./auth";

const HOUR = 3_600_000;

function setup(flags: ScenarioFlag[] = []) {
  const clock = { t: Date.parse("2026-12-14T09:00:00Z") };
  const now = () => clock.t;
  const limiter = new RateLimiter({ max: 5, windowMs: 900_000, now });
  const codeLimiter = new RateLimiter({ max: 5, windowMs: 900_000, lockMs: 900_000, now });
  const auth = new MockAuthService({ flags: new Set(flags), now: () => new Date(clock.t) }, { limiter, codeLimiter });
  return { auth, clock };
}

const ENGINEER: RegisterEngineerInput = {
  name: "Amani Odhiambo",
  email: "Amani.Odhiambo@example.com",
  phone: "+254711222333",
  discipline: "civil",
  password: "long enough password",
  acceptedTerms: true,
};

const EMPLOYER: RegisterEmployerInput = {
  contactName: "Zawadi Mutua",
  email: "zawadi@kilele.example.com",
  phone: "+254722333444",
  companyName: "Kilele Construction",
  registrationNumber: "PVT-2026-0042",
  password: "another long password",
  acceptedTerms: true,
};

const isForm = (r: unknown): r is FormState => typeof r === "object" && r !== null && "status" in r;
const outbox = () => outboxInStore(getStore());
const tokenFrom = (link: string | undefined) => link?.split("/").pop() ?? "";

beforeEach(() => {
  vi.stubEnv("SERVICES", "mock");
  resetStore();
});
afterEach(() => vi.unstubAllEnvs());

describe("MockAuthService.registerEngineer / registerEmployer", () => {
  it("creates an unverified engineer who can sign in with their own password, and emails a link", async () => {
    const { auth } = setup();
    const r = await auth.registerEngineer(ENGINEER);
    if (isForm(r)) throw new Error("expected a user id");
    expect(r.challenge).toMatch(/^[0-9a-f]{48}$/);
    const user = usersInStore(getStore()).get(r.userId)!;
    expect(user).toMatchObject({ name: "Amani Odhiambo", initials: "AO", role: "engineer", emailVerified: false, phoneVerified: false });
    expect(outbox().at(-1)).toMatchObject({ to: "amani.odhiambo@example.com", kind: "verify_email", link: expect.stringMatching(/^\/verify\/email\/[A-Za-z0-9_-]{32,}$/) });
    expect((await auth.authenticate("amani.odhiambo@example.com", ENGINEER.password)).status).toBe("ok");
    expect((await auth.authenticate(ENGINEER.phone, ENGINEER.password)).status).toBe("ok");
    expect((await auth.authenticate(ENGINEER.email, DEMO_PASSWORD)).status).toBe("invalid");
  });

  it("creates an employer as owner of an unverified company", async () => {
    const { auth } = setup();
    const r = await auth.registerEmployer(EMPLOYER);
    if (isForm(r)) throw new Error("expected a user id");
    expect(usersInStore(getStore()).get(r.userId)).toMatchObject({
      role: "employer",
      companyRole: "owner",
      company: { name: "Kilele Construction", verified: false, plan: "free" },
    });
  });

  it("register duplicate email error: reported to the caller on the field, and the owner is told by email", async () => {
    const { auth } = setup();
    const r = await auth.registerEngineer({ ...ENGINEER, email: DEMO_ACCOUNTS.engineer.email.toUpperCase() });
    expect(isForm(r) && r.errors).toEqual({ email: [expect.any(String)] });
    expect(outbox().at(-1)).toMatchObject({ to: DEMO_ACCOUNTS.engineer.email, kind: "account_exists" });
    const byPhone = await auth.registerEmployer({ ...EMPLOYER, phone: DEMO_ACCOUNTS.employer_owner.phone });
    expect(isForm(byPhone) && Object.keys(byPhone.errors)).toEqual(["phone"]);
  });

  it("never keeps the password in the store as written", async () => {
    const { auth } = setup();
    await auth.registerEngineer(ENGINEER);
    expect(JSON.stringify([...(getStore().data["users.logins"] as Map<string, unknown>).values()])).not.toContain(ENGINEER.password);
  });
});

describe("MockAuthService.verifyTotp", () => {
  async function challengeFor(auth: MockAuthService) {
    const r = await auth.authenticate(DEMO_ACCOUNTS.admin.email, DEMO_PASSWORD);
    return r.challenge!;
  }
  const admin = DEMO_ACCOUNTS.admin.user.id;

  it("accepts the demo code or recovery code with the challenge from the password step", async () => {
    const { auth } = setup();
    expect(await auth.verifyTotp(admin, DEMO_CODE, await challengeFor(auth))).toEqual({ sessionToken: expect.stringMatching(/^[0-9a-f]{48}$/) });
    expect(await auth.verifyTotp(admin, DEMO_RECOVERY_CODE.toLowerCase(), await challengeFor(auth))).not.toBeNull();
  });

  it("refuses a wrong code, a missing or foreign challenge, and a challenge used once already", async () => {
    const { auth } = setup();
    const c = await challengeFor(auth);
    expect(await auth.verifyTotp(admin, "000000", c)).toBeNull();
    expect(await auth.verifyTotp(admin, DEMO_CODE, null)).toBeNull();
    expect(await auth.verifyTotp(admin, DEMO_CODE, "f".repeat(48))).toBeNull();
    expect(await auth.verifyTotp(DEMO_ACCOUNTS.engineer.user.id, DEMO_CODE, c)).toBeNull();
    expect(await auth.verifyTotp(admin, DEMO_CODE, c)).not.toBeNull();
    expect(await auth.verifyTotp(admin, DEMO_CODE, c)).toBeNull();
  });

  it("a challenge lasts 10 minutes", async () => {
    const { auth, clock } = setup();
    const c = await challengeFor(auth);
    clock.t += 10 * 60_000;
    expect(await auth.verifyTotp(admin, DEMO_CODE, c)).toBeNull();
  });

  it("5 wrong codes lock the user for 15 minutes, even with a fresh challenge (no brute force of 6 digits)", async () => {
    const { auth, clock } = setup();
    for (let i = 0; i < 5; i++) expect(await auth.verifyTotp(admin, String(100000 + i), await challengeFor(auth))).toBeNull();
    expect(await auth.verifyTotp(admin, DEMO_CODE, await challengeFor(auth))).toBeNull();
    clock.t += 15 * 60_000;
    expect(await auth.verifyTotp(admin, DEMO_CODE, await challengeFor(auth))).not.toBeNull();
  });
});

describe("MockAuthService.verifyEmail / resendEmail", () => {
  it("verify email ok, expired, invalid states", async () => {
    const { auth, clock } = setup();
    const r = await auth.registerEngineer(ENGINEER);
    if (isForm(r)) throw new Error("expected a user id");
    const token = tokenFrom(outbox().at(-1)?.link);
    expect(await auth.verifyEmail(token)).toBe("ok");
    expect(usersInStore(getStore()).get(r.userId)!.emailVerified).toBe(true);
    expect(await auth.verifyEmail(token)).toBe("ok"); // opened twice (mail scanners)
    expect(await auth.verifyEmail(EXPIRED_VERIFY_TOKEN)).toBe("expired");
    expect(await auth.verifyEmail("no-such-token-at-all-0000000000")).toBe("invalid");
    expect(await auth.verifyEmail(EXPIRED_RESET_TOKEN)).toBe("invalid"); // a reset link is not a verify link
    expect(await auth.verifyEmail(DEMO_VERIFY_TOKEN)).toBe("ok");
    await auth.resendEmail(r.userId, r.challenge); // verified: nothing sent
    expect(outbox().filter((m) => m.kind === "verify_email")).toHaveLength(1);
    clock.t += 24 * HOUR;
    expect(await auth.verifyEmail(token)).toBe("expired");
  });

  it("resend sends a new link while unverified, with the sign-up challenge or for the signed-in user (null)", async () => {
    const { auth } = setup();
    const r = await auth.registerEngineer(ENGINEER);
    if (isForm(r)) throw new Error("expected a user id");
    await auth.resendEmail(r.userId, r.challenge);
    await auth.resendEmail(r.userId, null);
    await auth.resendEmail("nobody", r.challenge);
    const links = outbox().filter((m) => m.kind === "verify_email").map((m) => m.link);
    expect(links).toHaveLength(3);
    expect(new Set(links).size).toBe(3);
  });

  it("resend is bound to the challenge: a bare user id with a wrong or stale challenge sends nothing", async () => {
    const { auth, clock } = setup();
    const r = await auth.registerEngineer(ENGINEER);
    if (isForm(r)) throw new Error("expected a user id");
    const other = await auth.registerEmployer(EMPLOYER);
    if (isForm(other)) throw new Error("expected a user id");
    await auth.resendEmail(r.userId, "f".repeat(48));
    await auth.resendEmail(r.userId, other.challenge);
    clock.t += HOUR;
    await auth.resendEmail(r.userId, r.challenge);
    expect(outbox().filter((m) => m.kind === "verify_email")).toHaveLength(2); // the two sign-up mails only
  });
});

describe("MockAuthService phone codes", () => {
  it("texts the demo code and verifies the phone with it", async () => {
    const { auth } = setup();
    const r = await auth.registerEngineer(ENGINEER);
    if (isForm(r)) throw new Error("expected a user id");
    await auth.sendPhoneOtp(r.userId);
    expect(outbox().at(-1)).toMatchObject({ to: ENGINEER.phone, kind: "sms_code", text: expect.stringContaining(DEMO_CODE) });
    expect(await auth.verifyPhone(r.userId, "999999")).toBe(false);
    expect(await auth.verifyPhone(r.userId, DEMO_CODE)).toBe(true);
    expect(usersInStore(getStore()).get(r.userId)!.phoneVerified).toBe(true);
  });

  it("locks after 5 wrong codes", async () => {
    const { auth } = setup();
    const id = DEMO_ACCOUNTS.engineer.user.id;
    for (let i = 0; i < 5; i++) await auth.verifyPhone(id, "111111");
    expect(await auth.verifyPhone(id, DEMO_CODE)).toBe(false);
  });
});

describe("MockAuthService password reset", () => {
  it("emails a link for a known email or phone, nothing otherwise; the link sets a new password once", async () => {
    const { auth } = setup();
    await auth.requestPasswordReset("nobody@example.com");
    expect(outbox()).toHaveLength(0);
    await auth.requestPasswordReset(` ${DEMO_ACCOUNTS.engineer.phone} `);
    const mail = outbox().at(-1)!;
    expect(mail).toMatchObject({ to: DEMO_ACCOUNTS.engineer.email, kind: "reset_password", link: expect.stringMatching(/^\/reset-password\/[A-Za-z0-9_-]{32,}$/) });
    const token = tokenFrom(mail.link);
    expect(await auth.resetPassword(token, "a brand new password")).toBe(true);
    expect(await auth.resetPassword(token, "again and again")).toBe(false);
    expect((await auth.authenticate(DEMO_ACCOUNTS.engineer.email, "a brand new password")).status).toBe("ok");
    expect((await auth.authenticate(DEMO_ACCOUNTS.engineer.email, DEMO_PASSWORD)).status).toBe("invalid");
  });

  it("refuses expired, unknown and verify tokens", async () => {
    const { auth, clock } = setup();
    expect(await auth.resetPassword(EXPIRED_RESET_TOKEN, "a brand new password")).toBe(false);
    expect(await auth.resetPassword(DEMO_VERIFY_TOKEN, "a brand new password")).toBe(false);
    expect(await auth.resetPassword("x".repeat(40), "a brand new password")).toBe(false);
    await auth.requestPasswordReset(DEMO_ACCOUNTS.engineer.email);
    clock.t += HOUR;
    expect(await auth.resetPassword(tokenFrom(outbox().at(-1)?.link), "a brand new password")).toBe(false);
  });
});

describe("social sign-up (mock)", () => {
  it("a new social user has no role until completeSocialSignup", async () => {
    const { auth, clock } = setup();
    const { userId: id, challenge } = createSocialUser("google", clock.t);
    expect(usersInStore(getStore()).get(id)).toMatchObject({ emailVerified: true });
    // No password: the account cannot be reached through the password form.
    expect((await auth.authenticate(`${id}@social.example.com`, DEMO_PASSWORD)).status).toBe("invalid");
    expect(await auth.completeSocialSignup(id, "employer", "f".repeat(48))).toBe(false);
    expect(usersInStore(getStore()).get(id)!.role).toBe("engineer");
    expect(await auth.completeSocialSignup(id, "employer", challenge)).toBe(true);
    expect(usersInStore(getStore()).get(id)).toMatchObject({ role: "employer", companyRole: "owner", company: null });
    expect(await auth.completeSocialSignup(id, "engineer", challenge)).toBe(false); // spent
  });

  it("completeSocialSignup cannot change the role of an existing account", async () => {
    const { auth, clock } = setup();
    const { challenge } = createSocialUser("google", clock.t);
    expect(await auth.completeSocialSignup(DEMO_ACCOUNTS.engineer.user.id, "employer", challenge)).toBe(false);
    expect(usersInStore(getStore()).get(DEMO_ACCOUNTS.engineer.user.id)!.role).toBe("engineer");
  });
});
