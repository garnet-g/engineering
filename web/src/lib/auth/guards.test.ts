// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { redirectTarget, setMockCookies, setMockHeaders } from "../../../test/next-mocks";
import { sessionCookieFor } from "../../../test/session";
import type { AccountKey } from "@/mock/fixtures/users";
import { resetStore } from "@/mock/store";
import { getCurrentUser } from "./current-user";
import { MockAuthService } from "@/mock/services/auth";
import {
  clientIp,
  currentPage,
  publicActionGuard,
  identifierLimit,
  UNKNOWN_CLIENT_LIMITS,
  resetPublicActionLimits,
  trustedProxyHops,
  requireAnyPermission,
  requireCompanyRole,
  requirePermission,
  requireRole,
  requireUser,
  requireVerifiedEmail,
} from "./guards";

async function signIn(account: AccountKey, extra: Record<string, string> = {}) {
  const { jar } = await sessionCookieFor(account);
  setMockCookies({ ...jar, ...extra });
}

beforeEach(() => {
  vi.stubEnv("SERVICES", "mock");
  resetStore();
  setMockCookies({});
  setMockHeaders({ host: "localhost:3000" });
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("anonymous", () => {
  it("requireRole redirects even when middleware is bypassed", async () => {
    // No x-ec-path header (middleware never ran) and no session: still sent to login.
    expect(await redirectTarget(() => requireRole("employer"))).toBe("/login?next=%2F");
    expect(await redirectTarget(() => requireUser())).toBe("/login?next=%2F");
    expect(await redirectTarget(() => requirePermission("audit"))).toBe("/login?next=%2F");
    expect(await redirectTarget(() => requireCompanyRole("owner"))).toBe("/login?next=%2F");
    expect(await redirectTarget(() => requireAnyPermission())).toBe("/login?next=%2F");
    expect(await redirectTarget(() => requireVerifiedEmail())).toBe("/login?next=%2F");
  });

  it("comes back to the page the middleware saw", async () => {
    setMockHeaders({ host: "localhost:3000", "x-ec-path": "/me/alerts?tab=sms" });
    expect(await redirectTarget(() => requireUser())).toBe("/login?next=%2Fme%2Falerts%3Ftab%3Dsms");
  });

  it("an explicit next wins, through safeNext", async () => {
    expect(await redirectTarget(() => requireUser("/jobs?q=a"))).toBe("/login?next=%2Fjobs%3Fq%3Da");
    expect(await redirectTarget(() => requireUser("//evil.com"))).toBe("/login?next=%2F");
  });

  it("a Server Action comes back to the page it was posted from (same-site Referer)", async () => {
    setMockHeaders({ host: "localhost:3000", "next-action": "abc", referer: "http://localhost:3000/jobs?q=civil" });
    expect(await redirectTarget(() => requireUser())).toBe("/login?next=%2Fjobs%3Fq%3Dcivil");
  });

  it.each([
    "https://evil.com/jobs",
    "//evil.com",
    "javascript:alert(1)",
    "http://localhost:3000//evil.com",
    "http://evil.com@localhost.evil.com/",
    "http://localhost:3000/\\evil.com",
    "",
  ])("a hostile Referer %j falls back to /", async (referer) => {
    setMockHeaders({ host: "localhost:3000", "next-action": "abc", referer });
    const target = (await redirectTarget(() => requireUser()))!;
    expect(target).toBe("/login?next=%2F");
    expect(target).not.toContain("evil");
  });

  it("a hostile x-ec-path falls back to /", async () => {
    setMockHeaders({ host: "localhost:3000", "x-ec-path": "//evil.com" });
    expect(await currentPage()).toBe("/");
  });

  it("an expired or tampered session is anonymous", async () => {
    setMockCookies({ ec_session: "Fe26.2**tampered" });
    expect(await getCurrentUser()).toBeNull();
    expect(await redirectTarget(() => requireUser())).toBe("/login?next=%2F");
  });

  it("a session for a user who no longer exists is anonymous", async () => {
    const { sealSession } = await import("../../../test/session");
    setMockCookies({ ec_session: await sealSession({ sid: "s", userId: "u-deleted", csrf: "c", issuedAt: Date.now() }) });
    expect(await getCurrentUser()).toBeNull();
  });

  it("a pending (2FA) user is not signed in", async () => {
    const { sealSession } = await import("../../../test/session");
    setMockCookies({ ec_session: await sealSession({ sid: "s", pendingUserId: "u-adm-baraka", csrf: "c", issuedAt: Date.now() }) });
    expect(await getCurrentUser()).toBeNull();
  });
});

describe("signed in", () => {
  it("passes a matching guard and returns the user", async () => {
    await signIn("employer_owner");
    expect((await requireUser()).name).toBe("Otieno Ochieng");
    expect((await requireRole("employer")).companyRole).toBe("owner");
    expect((await requireCompanyRole("owner", "recruiter")).role).toBe("employer");
  });

  it("wrong role gets the 403 page, never the login page", async () => {
    await signIn("engineer");
    expect(await redirectTarget(() => requireRole("employer"))).toBe("/forbidden");
    expect(await redirectTarget(() => requireRole("admin"))).toBe("/forbidden");
    expect(await redirectTarget(() => requireCompanyRole("owner"))).toBe("/forbidden");
    expect(await redirectTarget(() => requirePermission("verify"))).toBe("/forbidden");
    expect(await redirectTarget(() => requireAnyPermission())).toBe("/forbidden");
  });

  it("company role guard", async () => {
    await signIn("employer_viewer");
    expect(await redirectTarget(() => requireCompanyRole("owner"))).toBe("/forbidden");
    await signIn("employer_recruiter");
    expect(await redirectTarget(() => requireCompanyRole("owner", "recruiter"))).toBeNull();
    await signIn("admin");
    expect(await redirectTarget(() => requireCompanyRole("owner"))).toBe("/forbidden");
  });

  it("admin permission guards", async () => {
    await signIn("admin");
    expect(await redirectTarget(() => requirePermission("audit"))).toBeNull();
    expect(await redirectTarget(() => requireAnyPermission())).toBeNull();
    await signIn("employer_owner");
    expect(await redirectTarget(() => requirePermission("audit"))).toBe("/forbidden");
  });

  it("verified email guard follows the scenario", async () => {
    await signIn("engineer");
    expect(await redirectTarget(() => requireVerifiedEmail())).toBeNull();
    await signIn("engineer", { dev_scenario: "email_unverified" });
    expect(await redirectTarget(() => requireVerifiedEmail())).toBe("/forbidden?reason=verify_email");
  });

  it("guards work when mock is off", async () => {
    vi.stubEnv("SERVICES", "http");
    vi.stubEnv("API_BASE_URL", "https://api.example.test");
    vi.stubEnv("SESSION_SECRET", "s".repeat(40));
    setMockCookies({});
    expect(await redirectTarget(() => requireUser())).toBe("/login?next=%2F");
  });
});

describe("clientIp and TRUSTED_PROXY_HOPS", () => {
  const xff = (v: string, extra: Record<string, string> = {}) => setMockHeaders({ host: "localhost:3000", "x-forwarded-for": v, ...extra });

  it("reads TRUSTED_PROXY_HOPS as a small non-negative integer, default 0", () => {
    for (const [v, n] of [[undefined, 0], ["", 0], ["0", 0], ["1", 1], ["2", 2], ["-1", 0], ["1.5", 0], ["abc", 0], ["99", 0]] as const) {
      if (v === undefined) vi.stubEnv("TRUSTED_PROXY_HOPS", undefined as unknown as string);
      else vi.stubEnv("TRUSTED_PROXY_HOPS", v);
      expect(trustedProxyHops()).toBe(n);
    }
  });

  it("hops=0 ignores X-Forwarded-For and X-Real-IP entirely", async () => {
    vi.stubEnv("TRUSTED_PROXY_HOPS", "0");
    xff("203.0.113.7", { "x-real-ip": "203.0.113.8" });
    expect(await clientIp()).toBeNull();
  });

  it("hops=1 takes the rightmost address", async () => {
    vi.stubEnv("TRUSTED_PROXY_HOPS", "1");
    xff("198.51.100.1, 10.0.0.2 , 203.0.113.7");
    expect(await clientIp()).toBe("203.0.113.7");
  });

  it("hops=2 takes the second address from the right", async () => {
    vi.stubEnv("TRUSTED_PROXY_HOPS", "2");
    xff("198.51.100.1, 203.0.113.7, 10.0.0.2");
    expect(await clientIp()).toBe("203.0.113.7");
    xff("2001:db8::1, 10.0.0.2");
    expect(await clientIp()).toBe("2001:db8::1");
  });

  it("fewer entries than hops, no header, or a non-IP value gives null", async () => {
    vi.stubEnv("TRUSTED_PROXY_HOPS", "2");
    xff("203.0.113.7");
    expect(await clientIp()).toBeNull();
    setMockHeaders({ host: "localhost:3000", "x-real-ip": "203.0.113.7" });
    expect(await clientIp()).toBeNull();
    vi.stubEnv("TRUSTED_PROXY_HOPS", "1");
    xff("203.0.113.7, evil<host>");
    expect(await clientIp()).toBeNull();
    xff("203.0.113.7, ");
    expect(await clientIp()).toBeNull();
  });

  it("a spoofed leftmost entry cannot change the result", async () => {
    vi.stubEnv("TRUSTED_PROXY_HOPS", "1");
    const seen = new Set<string | null>();
    for (const spoof of ["1.1.1.1", "2.2.2.2, 3.3.3.3", "", "unknown"]) {
      xff(`${spoof ? `${spoof}, ` : ""}203.0.113.7`);
      seen.add(await clientIp());
    }
    expect([...seen]).toEqual(["203.0.113.7"]);
  });
});

describe("publicActionGuard", () => {
  beforeEach(() => {
    resetPublicActionLimits();
    vi.stubEnv("TRUSTED_PROXY_HOPS", "1");
    setMockHeaders({ host: "localhost:3000", "x-forwarded-for": "9.9.9.9, 203.0.113.7" });
  });

  it("returns the trusted address and the user while allowed", async () => {
    await signIn("engineer");
    const gate = await publicActionGuard("contact");
    expect(gate).toMatchObject({ allowed: true, clientIp: "203.0.113.7" });
    expect(gate.allowed && gate.user?.role).toBe("engineer");
  });

  it("does not look the session up once the limit refuses (spam never reaches the backend)", async () => {
    await signIn("engineer");
    for (let i = 0; i < 5; i++) await publicActionGuard("contact");
    const getUser = vi.spyOn(MockAuthService.prototype, "getUser");
    const gate = await publicActionGuard("contact");
    expect(gate.allowed).toBe(false);
    expect(getUser).not.toHaveBeenCalled();
  });
});

describe("publicActionGuard without a trusted client address", () => {
  beforeEach(() => {
    resetPublicActionLimits();
    vi.stubEnv("TRUSTED_PROXY_HOPS", "0");
    setMockHeaders({ host: "localhost:3000", "x-forwarded-for": "198.51.100.1" });
  });

  it("credential keys use a high site-wide ceiling, not the per-client one: 600 logins, 300 codes, 100 sign-ups per 10 minutes", async () => {
    expect(UNKNOWN_CLIENT_LIMITS).toEqual({
      login: { max: 600, windowMs: 600_000 },
      twofa: { max: 300, windowMs: 600_000 },
      signup: { max: 100, windowMs: 600_000 },
    });
    for (const [key, max] of [["login", 600], ["twofa", 300], ["signup", 100]] as const) {
      for (let i = 0; i < max; i++) expect((await publicActionGuard(key)).allowed).toBe(true);
      expect(await publicActionGuard(key)).toMatchObject({ allowed: false, retryAfter: expect.any(Number) });
    }
  });

  it("the other sign-in keys skip the per-client limit", async () => {
    for (const key of ["complete", "forgot", "reset", "resend", "otp"] as const) {
      for (let i = 0; i < 40; i++) expect((await publicActionGuard(key)).allowed).toBe(true);
    }
  });

  it("contact keeps the shared bucket", async () => {
    for (let i = 0; i < 5; i++) await publicActionGuard("contact");
    expect((await publicActionGuard("contact")).allowed).toBe(false);
  });

  it("with a trusted address the per-client limits apply and the site-wide ceiling is not used", async () => {
    vi.stubEnv("TRUSTED_PROXY_HOPS", "1");
    for (let i = 0; i < 30; i++) expect((await publicActionGuard("login")).allowed).toBe(true);
    expect((await publicActionGuard("login")).allowed).toBe(false);
    setMockHeaders({ host: "localhost:3000", "x-forwarded-for": "198.51.100.2" });
    expect((await publicActionGuard("login")).allowed).toBe(true);
  });
});

describe("identifierLimit", () => {
  beforeEach(() => resetPublicActionLimits());

  it("forgot and signup: 3 per hour per normalised identifier and client address", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      vi.setSystemTime(new Date("2026-12-14T09:00:00Z"));
      const ip = "203.0.113.5";
      expect(identifierLimit("forgot", " A@Example.com ", ip)).toBe(true);
      expect(identifierLimit("forgot", "a@example.com", ip)).toBe(true);
      expect(identifierLimit("forgot", "A@EXAMPLE.COM", ip)).toBe(true);
      expect(identifierLimit("forgot", "a@example.com", ip)).toBe(false);
      expect(identifierLimit("forgot", "b@example.com", ip)).toBe(true);
      expect(identifierLimit("signup", "a@example.com", ip)).toBe(true); // separate window per key
      // Phone spellings count as one number.
      for (const p of ["0711 222 333", "+254711222333", "254-711-222-333"]) expect(identifierLimit("signup", p, ip)).toBe(true);
      expect(identifierLimit("signup", "+254 711 222 333", ip)).toBe(false);
      vi.setSystemTime(new Date("2026-12-14T10:00:00Z"));
      expect(identifierLimit("forgot", "a@example.com", ip)).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it("an attacker's address spending the quota for a victim never blocks the victim's own address", () => {
    for (let i = 0; i < 3; i++) identifierLimit("forgot", "victim@example.com", "198.51.100.66");
    expect(identifierLimit("forgot", "victim@example.com", "198.51.100.66")).toBe(false);
    expect(identifierLimit("forgot", "victim@example.com", "203.0.113.20")).toBe(true);
    for (let i = 0; i < 3; i++) identifierLimit("signup", "victim@example.com", "198.51.100.66");
    expect(identifierLimit("signup", "victim@example.com", "203.0.113.20")).toBe(true);
  });

  it("with no client address: forgot is 5 per hour per identifier; signup and resend keep their caps", () => {
    for (let i = 0; i < 5; i++) expect(identifierLimit("forgot", "a@example.com", null)).toBe(true);
    expect(identifierLimit("forgot", "a@example.com", null)).toBe(false);
    for (let i = 0; i < 3; i++) expect(identifierLimit("signup", "a@example.com", null)).toBe(true);
    expect(identifierLimit("signup", "a@example.com", null)).toBe(false);
  });

  it("resend: 3 per 10 minutes per user", () => {
    for (let i = 0; i < 3; i++) expect(identifierLimit("resend", "u-1", null)).toBe(true);
    expect(identifierLimit("resend", "u-1", null)).toBe(false);
    expect(identifierLimit("resend", "u-2", null)).toBe(true);
  });
});
