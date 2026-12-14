// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ScenarioFlag } from "../scenarios";
import { DEMO_ACCOUNTS, DEMO_PASSWORD, demoPassword } from "../fixtures/users";
import { RateLimiter } from "../rate-limit";
import { getStore, resetStore } from "../store";
import { MockAuthService, usersInStore } from "./auth";

const FICTIONAL_EMPLOYERS = ["Mara Structures", "Savanna Grid", "Nyota Labs", "Kilele Construction", "Tembo Rail", "Maji Works", "Jua Energy", "Pwani Marine"];

function setup(flags: ScenarioFlag[] = []) {
  const clock = { t: 1_000_000 };
  const limiter = new RateLimiter({ max: 5, windowMs: 900_000, now: () => clock.t });
  const auth = new MockAuthService({ flags: new Set(flags), now: () => new Date(clock.t) }, { limiter });
  return { auth, clock };
}

const eng = DEMO_ACCOUNTS.engineer;
const PW = DEMO_PASSWORD;

beforeEach(() => {
  vi.stubEnv("SERVICES", "mock");
  resetStore();
});
afterEach(() => vi.unstubAllEnvs());

describe("demo accounts", () => {
  it("cover the five demo roles with fictional employers and example.com emails", () => {
    expect(Object.keys(DEMO_ACCOUNTS)).toEqual(["engineer", "employer_owner", "employer_recruiter", "employer_viewer", "admin"]);
    expect(DEMO_ACCOUNTS.employer_owner.user.companyRole).toBe("owner");
    expect(DEMO_ACCOUNTS.employer_recruiter.user.companyRole).toBe("recruiter");
    expect(DEMO_ACCOUNTS.employer_viewer.user.companyRole).toBe("viewer");
    for (const a of Object.values(DEMO_ACCOUNTS)) {
      expect(a.email).toMatch(/@example\.com$/);
      if (a.user.company) expect(FICTIONAL_EMPLOYERS).toContain(a.user.company.name);
    }
  });

  it("admin has every permission and 2FA on", () => {
    expect([...DEMO_ACCOUNTS.admin.user.permissions].sort()).toEqual(["audit", "content", "moderate", "users", "verify"]);
    expect(DEMO_ACCOUNTS.admin.twofa).toBe(true);
  });

  it("the demo password exists only in mock mode", () => {
    expect(PW).toBe("engineers-demo");
    expect(demoPassword()).toBe("engineers-demo");
    vi.stubEnv("SERVICES", "http");
    expect(demoPassword()).toBeNull();
  });
});

describe("MockAuthService.authenticate", () => {
  it("ok by email (any case) or phone", async () => {
    const { auth } = setup();
    expect(await auth.authenticate(eng.email.toUpperCase(), PW)).toEqual({ status: "ok", userId: eng.user.id, sessionToken: expect.stringMatching(/^[0-9a-f]{48}$/) });
    expect((await auth.authenticate(` ${eng.phone} `, PW)).status).toBe("ok");
  });

  it("admin needs 2FA", async () => {
    const { auth } = setup();
    const r = await auth.authenticate(DEMO_ACCOUNTS.admin.email, PW);
    expect(r).toEqual({ status: "needs_2fa", userId: DEMO_ACCOUNTS.admin.user.id, challenge: expect.stringMatching(/^[0-9a-f]{48}$/) });
    expect(r).not.toHaveProperty("sessionToken");
  });

  it("twofa scenario asks every account for a code", async () => {
    const { auth } = setup(["twofa"]);
    expect((await auth.authenticate(eng.email, PW)).status).toBe("needs_2fa");
  });

  it.each([
    ["nobody@example.com", PW],
    [eng.email, "wrong"],
    [eng.email, ""],
    ["", ""],
    [eng.email, PW + " "],
  ])("invalid is generic for %j / %j", async (identifier, password) => {
    const { auth } = setup();
    expect(await auth.authenticate(identifier, password)).toEqual({ status: "invalid" });
  });

  it("the demo password is never accepted outside mock mode", async () => {
    const { auth } = setup();
    vi.stubEnv("SERVICES", "http");
    expect(await auth.authenticate(eng.email, PW)).toEqual({ status: "invalid" });
    vi.stubEnv("SERVICES", "");
    vi.stubEnv("MOCK", "");
    vi.stubEnv("NODE_ENV", "production");
    expect(await auth.authenticate(eng.email, PW)).toEqual({ status: "invalid" });
  });

  it("rate limited after five failures, with retryAfter counting down", async () => {
    const { auth, clock } = setup();
    for (let i = 0; i < 5; i++) expect((await auth.authenticate(eng.email, "wrong")).status).toBe("invalid");
    expect(await auth.authenticate(eng.email, PW)).toEqual({ status: "rate_limited", retryAfter: 60 });
    clock.t += 30_000;
    expect(await auth.authenticate(eng.email, PW)).toEqual({ status: "rate_limited", retryAfter: 30 });
    clock.t += 29_500;
    expect((await auth.authenticate(eng.email, PW)).retryAfter).toBe(1);
    clock.t += 500;
    expect((await auth.authenticate(eng.email, PW)).status).toBe("ok");
  });

  it("the identifier is normalised for the limit", async () => {
    const { auth } = setup();
    for (let i = 0; i < 5; i++) await auth.authenticate(i % 2 ? eng.email.toUpperCase() : ` ${eng.email}`, "wrong");
    expect((await auth.authenticate(eng.email, PW)).status).toBe("rate_limited");
  });

  it("a successful sign-in clears the failures", async () => {
    const { auth } = setup();
    for (let i = 0; i < 4; i++) await auth.authenticate(eng.email, "wrong");
    expect((await auth.authenticate(eng.email, PW)).status).toBe("ok");
    for (let i = 0; i < 4; i++) expect((await auth.authenticate(eng.email, "wrong")).status).toBe("invalid");
    expect((await auth.authenticate(eng.email, PW)).status).toBe("ok");
  });

  it("rate_limited scenario answers rate_limited with a retryAfter", async () => {
    const { auth } = setup(["rate_limited"]);
    expect(await auth.authenticate(eng.email, PW)).toEqual({ status: "rate_limited", retryAfter: 60 });
  });

  it("uses a limiter kept in the store by default, so a store reset clears it", async () => {
    const auth = new MockAuthService({ flags: new Set(), now: () => new Date() });
    for (let i = 0; i < 5; i++) await auth.authenticate(eng.email, "wrong");
    expect((await new MockAuthService({ flags: new Set(), now: () => new Date() }).authenticate(eng.email, PW)).status).toBe("rate_limited");
    resetStore();
    expect((await auth.authenticate(eng.email, PW)).status).toBe("ok");
  });
});

describe("MockAuthService.getUser", () => {
  it("returns a copy", async () => {
    const { auth } = setup();
    const user = (await auth.getUser(DEMO_ACCOUNTS.employer_owner.user.id))!;
    expect(user.company?.name).toBe("Mara Structures");
    user.name = "changed";
    user.permissions.push("audit");
    const again = (await auth.getUser(DEMO_ACCOUNTS.employer_owner.user.id))!;
    expect(again.name).not.toBe("changed");
    expect(again.permissions).toEqual([]);
  });

  it("unknown or empty ids are null", async () => {
    const { auth } = setup();
    expect(await auth.getUser("nope")).toBeNull();
    expect(await auth.getUser("")).toBeNull();
    expect(await auth.getUser("__proto__")).toBeNull();
  });

  it("applies the email_unverified and phone_unverified scenarios", async () => {
    const { auth } = setup(["email_unverified", "phone_unverified"]);
    const user = (await auth.getUser(eng.user.id))!;
    expect(user.emailVerified).toBe(false);
    expect(user.phoneVerified).toBe(false);
  });

  it("a user removed from the store is gone (revocation)", async () => {
    const { auth } = setup();
    usersInStore(getStore()).delete(eng.user.id);
    expect(await auth.getUser(eng.user.id)).toBeNull();
  });
});
