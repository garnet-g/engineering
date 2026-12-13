// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cookieSets, mockCookies, setMockCookies } from "../../../test/next-mocks";
import { sealSession } from "../../../test/session";
import {
  endSession,
  getSession,
  readSession,
  SESSION_COOKIE,
  SESSION_MAX_AGE,
  sessionOptions,
  sessionPassword,
  startSession,
} from "./session";

beforeEach(() => {
  vi.stubEnv("SERVICES", "mock");
  setMockCookies({});
});
afterEach(() => vi.unstubAllEnvs());

describe("session cookie flags", () => {
  it("HttpOnly, SameSite Lax, path /, 7 days, not Secure in test", async () => {
    await startSession("u-eng-wanjiru");
    const set = cookieSets().find((c) => c.name === SESSION_COOKIE)!;
    expect(set.options).toMatchObject({ httpOnly: true, sameSite: "lax", path: "/", maxAge: 604800, secure: false });
    expect(SESSION_MAX_AGE).toBe(604800);
  });

  it("Secure when NODE_ENV=production", async () => {
    vi.stubEnv("NODE_ENV", "production");
    expect(sessionOptions().cookieOptions).toMatchObject({ secure: true, httpOnly: true, sameSite: "lax" });
    await startSession("u-eng-wanjiru");
    expect(cookieSets().find((c) => c.name === SESSION_COOKIE)!.options.secure).toBe(true);
  });

  it("not Secure in development", () => {
    vi.stubEnv("NODE_ENV", "development");
    expect(sessionOptions().cookieOptions?.secure).toBe(false);
  });

  it("the cookie is named ec_session and sealed (no user id in clear text)", async () => {
    await startSession("u-eng-wanjiru");
    const value = mockCookies()[SESSION_COOKIE]!;
    expect(value).toBeTruthy();
    expect(value).not.toContain("u-eng-wanjiru");
  });
});

describe("startSession and endSession", () => {
  it("startSession rotates sid and csrf", async () => {
    await startSession("u-eng-wanjiru");
    const first = await readSession(mockCookies()[SESSION_COOKIE]);
    await startSession("u-eng-wanjiru");
    const second = await readSession(mockCookies()[SESSION_COOKIE]);
    expect(first.userId).toBe("u-eng-wanjiru");
    expect(second.userId).toBe("u-eng-wanjiru");
    expect(first.sid).toMatch(/^[0-9a-f]{32,}$/);
    expect(first.csrf).toMatch(/^[0-9a-f]{32,}$/);
    expect(second.sid).not.toBe(first.sid);
    expect(second.csrf).not.toBe(first.csrf);
    expect(typeof second.issuedAt).toBe("number");
  });

  it("startSession drops anything planted in the old session", async () => {
    setMockCookies({
      [SESSION_COOKIE]: await sealSession({ sid: "attacker", csrf: "attacker", pendingUserId: "u-adm-baraka", planted: "x" } as never),
    });
    await startSession("u-eng-wanjiru");
    const s = (await readSession(mockCookies()[SESSION_COOKIE])) as Record<string, unknown>;
    expect(s.sid).not.toBe("attacker");
    expect(s.csrf).not.toBe("attacker");
    expect(s).not.toHaveProperty("planted");
    expect(s).not.toHaveProperty("pendingUserId");
  });

  it("endSession clears the cookie", async () => {
    await startSession("u-eng-wanjiru");
    await endSession();
    expect(mockCookies()).not.toHaveProperty(SESSION_COOKIE);
    expect((await getSession()).userId).toBeUndefined();
  });

  it("a tampered or foreign cookie reads as an empty session", async () => {
    for (const v of ["garbage", "Fe26.2**abc", "", undefined]) {
      expect(await readSession(v)).toEqual({});
    }
    const other = await sealSession({ userId: "u-adm-baraka" });
    expect(await readSession(other.slice(0, -2) + "xx")).toEqual({});
  });
});

describe("SESSION_SECRET", () => {
  it("missing SESSION_SECRET throws outside MOCK", () => {
    vi.stubEnv("SERVICES", "http");
    vi.stubEnv("SESSION_SECRET", "");
    expect(() => sessionPassword()).toThrow(/SESSION_SECRET/);
  });

  it("a short SESSION_SECRET throws", () => {
    vi.stubEnv("SERVICES", "http");
    vi.stubEnv("SESSION_SECRET", "too-short");
    expect(() => sessionPassword()).toThrow(/at least 32/);
  });

  it("is used when set", () => {
    vi.stubEnv("SERVICES", "http");
    vi.stubEnv("SESSION_SECRET", "x".repeat(40));
    expect(sessionPassword()).toBe("x".repeat(40));
  });

  it("mock mode without it uses one random per-process secret", () => {
    vi.stubEnv("SESSION_SECRET", "");
    const a = sessionPassword();
    expect(a.length).toBeGreaterThanOrEqual(32);
    expect(sessionPassword()).toBe(a);
  });
});
