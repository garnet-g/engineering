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

describe("HttpAuthService sign-up and verification", () => {
  type Sent = { url: string; method: string; auth: string | null; body: unknown };
  let sent: Sent[];
  beforeEach(() => {
    sent = [];
    vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
      const headers = new Headers(init.headers);
      sent.push({ url, method: init.method ?? "GET", auth: headers.get("authorization"), body: init.body ? JSON.parse(String(init.body)) : null });
      return reply();
    });
  });

  const ENG = { name: "A B", email: "a@example.com", phone: "+254700000000", discipline: "civil", password: "pw-long-enough", acceptedTerms: true as const };

  it("registerEngineer posts the input and returns the user id and the pending challenge", async () => {
    reply = () => new Response(JSON.stringify({ userId: "u-9", challenge: "ch-9" }), { status: 201 });
    expect(await svc().registerEngineer(ENG)).toEqual({ userId: "u-9", challenge: "ch-9" });
    expect(sent[0]).toMatchObject({ url: `${BASE}/auth/register/engineer`, method: "POST", body: ENG });
  });

  it("422 field errors and 409 duplicates come back as FormState errors", async () => {
    reply = () => new Response(JSON.stringify({ errors: { email: ["bad"], password: ["short"] } }), { status: 422 });
    expect(await svc().registerEngineer(ENG)).toEqual({ status: "error", values: {}, errors: { email: ["bad"], password: ["short"] }, formErrors: [] });
    reply = () => new Response(JSON.stringify({ field: "phone" }), { status: 409 });
    expect(await svc().registerEmployer({ ...ENG, contactName: "A", companyName: "C", registrationNumber: "R1" })).toEqual({
      status: "error",
      values: {},
      errors: { phone: ["An account already uses this phone number."] },
      formErrors: [],
    });
  });

  it("tokens and codes travel in the body, never in the URL", async () => {
    reply = () => new Response(JSON.stringify({ result: "expired" }), { status: 200 });
    expect(await svc().verifyEmail("tok-secret")).toBe("expired");
    reply = () => new Response(JSON.stringify({ ok: true }), { status: 200 });
    expect(await svc().resetPassword("tok-secret-2", "new password")).toBe(true);
    reply = () => new Response(JSON.stringify({ sessionToken: "s-1" }), { status: 200 });
    expect(await svc().verifyTotp("u-1", "123456", "ch-1")).toEqual({ sessionToken: "s-1" });
    expect(sent.map((s) => s.url)).toEqual([`${BASE}/auth/verify-email`, `${BASE}/auth/password-reset/confirm`, `${BASE}/auth/2fa`]);
    expect(sent.map((s) => s.body)).toEqual([{ token: "tok-secret" }, { token: "tok-secret-2", password: "new password" }, { userId: "u-1", code: "123456", challenge: "ch-1" }]);
  });

  it("an unexpected verifyEmail answer is invalid; a 401 from 2FA is a wrong code", async () => {
    reply = () => new Response(JSON.stringify({ result: "<script>" }), { status: 200 });
    expect(await svc().verifyEmail("t")).toBe("invalid");
    reply = () => new Response("", { status: 401 });
    expect(await svc().verifyTotp("u-1", "000000", null)).toBeNull();
  });

  it("phone calls carry the signed-in user's token", async () => {
    reply = () => new Response(JSON.stringify({ verified: true }), { status: 200 });
    expect(await svc().verifyPhone("u-1", "123456")).toBe(true);
    reply = () => new Response(null, { status: 204 });
    await svc().sendPhoneOtp("u-1");
    expect(sent.map((s) => [s.url, s.auth])).toEqual([
      [`${BASE}/auth/phone/verify`, "Bearer services-token"],
      [`${BASE}/auth/phone/send`, "Bearer services-token"],
    ]);
  });

  it("a registration answer without a challenge is an error, not a sign-up", async () => {
    reply = () => new Response(JSON.stringify({ userId: "u-9" }), { status: 201 });
    await expect(svc().registerEngineer(ENG)).rejects.toThrow();
  });

  it("the remaining calls post to their endpoints, bound to the pending challenge", async () => {
    reply = () => new Response(null, { status: 204 });
    await svc().resendEmail("u-1", "ch-1");
    await svc().requestPasswordReset("a@example.com");
    expect(await svc().completeSocialSignup("u-1", "engineer", "ch-2")).toBe(true);
    expect(sent.map((s) => [s.url, s.body])).toEqual([
      [`${BASE}/auth/verify-email/resend`, { userId: "u-1", challenge: "ch-1" }],
      [`${BASE}/auth/password-reset`, { identifier: "a@example.com" }],
      [`${BASE}/auth/social/complete`, { userId: "u-1", role: "engineer", challenge: "ch-2" }],
    ]);
    expect(sent[0]!.auth).toBeNull();
  });

  it("resend for the signed-in user (no challenge) carries their session token", async () => {
    reply = () => new Response(null, { status: 204 });
    await svc().resendEmail("u-1", null);
    expect(sent[0]).toMatchObject({ url: `${BASE}/auth/verify-email/resend`, body: { userId: "u-1" }, auth: "Bearer services-token" });
  });

  it("a 401 from social completion (stale or wrong challenge) is false", async () => {
    reply = () => new Response("", { status: 401 });
    expect(await svc().completeSocialSignup("u-1", "engineer", "old")).toBe(false);
  });
});
