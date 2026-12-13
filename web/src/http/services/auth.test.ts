// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "../client";
import { HttpAuthService } from "./auth";

const BASE = "https://api.example.test";
type Call = { url: string; method: string; auth: string | null };
let calls: Call[];
let reply: () => Response;

beforeEach(() => {
  calls = [];
  reply = () => new Response(JSON.stringify({ id: "u-1" }), { status: 200 });
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    const headers = new Headers(init.headers);
    calls.push({ url, method: init.method ?? "GET", auth: headers.get("authorization") });
    return reply();
  });
});
afterEach(() => vi.unstubAllGlobals());

// The services' own token is deliberately different from the user's, to show which one is sent.
const svc = () => new HttpAuthService({ baseUrl: BASE, token: "services-token" });

describe("HttpAuthService.getUser", () => {
  it("asks the backend with the user's own session token", async () => {
    expect(await svc().getUser("u-1", "user-sid")).toEqual({ id: "u-1" });
    expect(calls).toEqual([{ url: `${BASE}/auth/users/u-1`, method: "GET", auth: "Bearer user-sid" }]);
  });

  it("a 401 (backend session revoked or expired) is a null user", async () => {
    reply = () => new Response(JSON.stringify({ error: "unauthorized" }), { status: 401 });
    expect(await svc().getUser("u-1", "user-sid")).toBeNull();
  });

  it("a 404 (no such user, closed or suspended) is a null user", async () => {
    reply = () => new Response("", { status: 404 });
    expect(await svc().getUser("u-1", "user-sid")).toBeNull();
  });

  it("no session token means nobody is signed in, without a backend call", async () => {
    expect(await svc().getUser("u-1", null)).toBeNull();
    expect(calls).toEqual([]);
  });

  it("other failures are errors (the page shows its error state)", async () => {
    reply = () => new Response("", { status: 500 });
    await expect(svc().getUser("u-1", "user-sid")).rejects.toBeInstanceOf(ApiError);
  });
});

describe("HttpAuthService.logout", () => {
  it("revokes the backend session with the user's token", async () => {
    reply = () => new Response(null, { status: 204 });
    await svc().logout("user-sid");
    expect(calls).toEqual([{ url: `${BASE}/auth/logout`, method: "POST", auth: "Bearer user-sid" }]);
  });

  it("a session the backend already ended (401) is not an error", async () => {
    reply = () => new Response("", { status: 401 });
    await expect(svc().logout("user-sid")).resolves.toBeUndefined();
  });
});
