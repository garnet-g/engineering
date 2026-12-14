// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mockCookies, redirectTarget, setMockCookies, setMockHeaders } from "../../../test/next-mocks";
import { sessionCookieFor } from "../../../test/session";
import { SESSION_COOKIE } from "@/lib/auth/session";
import { MockAuthService } from "@/mock/services/auth";
import { resetStore } from "@/mock/store";
import { logoutAction } from "./actions";
import { LOGOUT_TIMEOUT_MS } from "./logout";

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

  it("a backend logout that hangs does not hold up signing out: the cookie is cleared after about 2 s", async () => {
    expect(LOGOUT_TIMEOUT_MS).toBe(2000);
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    try {
      const logout = vi.spyOn(MockAuthService.prototype, "logout").mockReturnValue(new Promise<void>(() => {}));
      setMockCookies((await sessionCookieFor("engineer")).jar);
      let done = false;
      const target = redirectTarget(() => logoutAction()).finally(() => (done = true));
      // The session is unsealed (real async crypto) before the backend is called and the timer starts.
      while (logout.mock.calls.length === 0) await new Promise((r) => setImmediate(r));
      await vi.advanceTimersByTimeAsync(LOGOUT_TIMEOUT_MS - 1);
      expect(done).toBe(false);
      await vi.advanceTimersByTimeAsync(1);
      expect(await target).toBe("/?signed_out=1");
      expect(logout).toHaveBeenCalledTimes(1);
      expect(mockCookies()).not.toHaveProperty(SESSION_COOKIE);
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it("a quick backend logout does not wait for the timeout", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    try {
      setMockCookies((await sessionCookieFor("engineer")).jar);
      expect(await redirectTarget(() => logoutAction())).toBe("/?signed_out=1");
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it("a failed backend logout still clears the cookie", async () => {
    vi.spyOn(MockAuthService.prototype, "logout").mockRejectedValue(new Error("backend down"));
    setMockCookies((await sessionCookieFor("employer_owner")).jar);
    expect(await redirectTarget(() => logoutAction())).toBe("/?signed_out=1");
    expect(mockCookies()).not.toHaveProperty(SESSION_COOKIE);
  });
});
