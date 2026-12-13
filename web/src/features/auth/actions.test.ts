// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mockCookies, redirectTarget, setMockCookies, setMockHeaders } from "../../../test/next-mocks";
import { sessionCookieFor } from "../../../test/session";
import { SESSION_COOKIE } from "@/lib/auth/session";
import { MockAuthService } from "@/mock/services/auth";
import { resetStore } from "@/mock/store";
import { logoutAction } from "./actions";

beforeEach(() => {
  vi.stubEnv("SERVICES", "mock");
  resetStore();
  setMockCookies({});
  setMockHeaders({ host: "localhost:3000", "next-action": "x", referer: "http://localhost:3000/me/saved" });
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe("logoutAction", () => {
  it("is guarded: an expired session goes to login and the backend is not called", async () => {
    const logout = vi.spyOn(MockAuthService.prototype, "logout");
    setMockCookies({ [SESSION_COOKIE]: "Fe26.2**expired-or-tampered" });
    expect(await redirectTarget(() => logoutAction())).toBe("/login?next=%2Fme%2Fsaved");
    expect(logout).not.toHaveBeenCalled();
  });

  it("revokes the backend session with the user's token, clears the cookie and goes home", async () => {
    const logout = vi.spyOn(MockAuthService.prototype, "logout");
    const { jar, data } = await sessionCookieFor("engineer");
    setMockCookies(jar);
    expect(await redirectTarget(() => logoutAction())).toBe("/?signed_out=1");
    expect(logout).toHaveBeenCalledWith(data.sid);
    expect(mockCookies()).not.toHaveProperty(SESSION_COOKIE);
  });

  it("a failed backend logout still clears the cookie", async () => {
    vi.spyOn(MockAuthService.prototype, "logout").mockRejectedValue(new Error("backend down"));
    setMockCookies((await sessionCookieFor("employer_owner")).jar);
    expect(await redirectTarget(() => logoutAction())).toBe("/?signed_out=1");
    expect(mockCookies()).not.toHaveProperty(SESSION_COOKIE);
  });
});
