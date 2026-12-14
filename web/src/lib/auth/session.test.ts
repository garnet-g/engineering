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
  startPending,
  readPending,
  countPendingTry,
  PENDING_TTL_MS,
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

describe("pending sessions (password checked, not signed in)", () => {
  it("startPending rotates: drops the signed-in user and any old sid, issues a new csrf", async () => {
    await startSession("u-eng-wanjiru");
    const before = await readSession(mockCookies()[SESSION_COOKIE]);
    await startPending("2fa", { userId: "u-adm-baraka", token: "ch-1", next: "/admin/users" });
    const after = await readSession(mockCookies()[SESSION_COOKIE]);
    expect(after).toMatchObject({ pending: "2fa", pendingUserId: "u-adm-baraka", pendingToken: "ch-1", pendingNext: "/admin/users", pendingTries: 0 });
    expect(after.userId).toBeUndefined();
    expect(after.sid).toBeUndefined();
    expect(after.csrf).toMatch(/^[0-9a-f]{48}$/);
    expect(after.csrf).not.toBe(before.csrf);
  });

  it("a hostile next is never stored", async () => {
    await startPending("2fa", { userId: "u-1", next: "//evil.com" });
    expect((await readSession(mockCookies()[SESSION_COOKIE])).pendingNext).toBe("");
  });

  it("readPending answers only for the same kind and within its time", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      vi.setSystemTime(new Date("2026-12-14T09:00:00Z"));
      await startPending("2fa", { userId: "u-1", token: "ch" });
      expect(await readPending("role")).toBeNull();
      expect(await readPending("2fa")).toMatchObject({ userId: "u-1", token: "ch", next: "", tries: 0 });
      vi.setSystemTime(new Date(Date.now() + PENDING_TTL_MS["2fa"]));
      expect(await readPending("2fa")).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it("countPendingTry counts wrong codes in the session", async () => {
    await startPending("2fa", { userId: "u-1" });
    expect(await countPendingTry()).toBe(1);
    expect(await countPendingTry()).toBe(2);
    expect((await readPending("2fa"))!.tries).toBe(2);
  });

  it("a pending session is not signed in, and startSession replaces it", async () => {
    await startPending("role", { userId: "u-1" });
    expect((await getSession()).userId).toBeUndefined();
    await startSession("u-1");
    const s = await readSession(mockCookies()[SESSION_COOKIE]);
    expect(s.userId).toBe("u-1");
    expect(s.pending).toBeUndefined();
    expect(s.pendingUserId).toBeUndefined();
  });
});
