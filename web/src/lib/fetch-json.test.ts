import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fetchJson, FetchJsonError } from "./fetch-json";

const assign = vi.fn();

function respond(status: number, body: unknown) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(typeof body === "string" ? body : JSON.stringify(body), { status, headers: { "content-type": "application/json" } })),
  );
}

beforeEach(() => {
  assign.mockReset();
  vi.stubGlobal("location", { ...window.location, assign, pathname: "/me/messages/7", search: "?x=1" });
});
afterEach(() => vi.unstubAllGlobals());

describe("fetchJson", () => {
  it("returns parsed JSON on success and sends same-origin credentials", async () => {
    respond(200, { count: 3 });
    expect(await fetchJson<{ count: number }>("/api/notifications/badge")).toEqual({ count: 3 });
    const init = vi.mocked(fetch).mock.calls[0]![1]!;
    expect(init.credentials).toBe("same-origin");
    expect(new Headers(init.headers).get("accept")).toBe("application/json");
  });

  it("on 401 navigates to the login URL from the response", async () => {
    respond(401, { login: "/login?next=%2Fme%2Fmessages%2F7" });
    await expect(fetchJson("/api/x")).rejects.toBeInstanceOf(FetchJsonError);
    expect(assign).toHaveBeenCalledWith("/login?next=%2Fme%2Fmessages%2F7");
  });

  it.each(["//evil.com", "https://evil.com/login", "javascript:alert(1)", "/\\evil.com", "/%2F%2Fevil.com", 42, null])(
    "fetchJson follows 401 login only through safeNext (%j goes to /login)",
    async (login) => {
      respond(401, { login });
      await expect(fetchJson("/api/x")).rejects.toThrow();
      expect(assign).toHaveBeenCalledWith("/login");
    },
  );

  it("on 401 without a JSON body still goes to /login", async () => {
    respond(401, "<html>nope</html>");
    await expect(fetchJson("/api/x")).rejects.toThrow();
    expect(assign).toHaveBeenCalledWith("/login");
  });

  it("other errors throw with the status and do not navigate", async () => {
    respond(403, { error: "csrf" });
    await expect(fetchJson("/api/x")).rejects.toMatchObject({ status: 403 });
    expect(assign).not.toHaveBeenCalled();
  });
});
