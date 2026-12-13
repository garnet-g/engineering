// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { redirectTarget, setMockCookies, setMockHeaders } from "../../../test/next-mocks";
import { sessionCookieFor } from "../../../test/session";
import type { AccountKey } from "@/mock/fixtures/users";
import { resetStore } from "@/mock/store";
import { getCurrentUser } from "./current-user";
import {
  currentPage,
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
afterEach(() => vi.unstubAllEnvs());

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
