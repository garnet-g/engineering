// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HttpAdminService } from "./admin";
import { HttpEmployerService } from "./employers";
import { HttpPlanService } from "./plans";
import { HttpProfileService } from "./profiles";

const BASE = "https://api.example.test";
type Call = { url: string; method: string; auth: string | null; body: unknown };
let calls: Call[];
let reply: () => Response;

beforeEach(() => {
  calls = [];
  reply = () => new Response(JSON.stringify({ ok: true }), { status: 200 });
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    const headers = new Headers(init.headers);
    calls.push({ url, method: init.method ?? "GET", auth: headers.get("authorization"), body: init.body ? JSON.parse(String(init.body)) : undefined });
    return reply();
  });
});
afterEach(() => vi.unstubAllGlobals());

const cfg = { baseUrl: BASE, token: "user-sid" };
const notFound = () => new Response("", { status: 404 });

describe("HttpProfileService", () => {
  it("asks for the handle with the viewer's token; 404 is null", async () => {
    await new HttpProfileService(cfg).getPublic("amina-otieno", null);
    expect(calls).toEqual([{ url: `${BASE}/engineers/amina-otieno`, method: "GET", auth: "Bearer user-sid", body: undefined }]);
    reply = notFound;
    expect(await new HttpProfileService(cfg).getPublic("x", null)).toBeNull();
  });

  it("an odd handle is encoded, never a path", async () => {
    await new HttpProfileService({ baseUrl: BASE, token: null }).getPublic("../admin", null);
    expect(calls[0]!.url).toBe(`${BASE}/engineers/..%2Fadmin`);
    expect(calls[0]!.auth).toBeNull();
  });
});

describe("HttpEmployerService", () => {
  it("directory sends q and page", async () => {
    await new HttpEmployerService(cfg).directory("mara & co", 2);
    expect(calls[0]!.url).toBe(`${BASE}/companies?q=mara+%26+co&page=2`);
  });

  it("getPublic: 404 is null; publicJobs: 404 is empty", async () => {
    reply = notFound;
    expect(await new HttpEmployerService(cfg).getPublic("nope")).toBeNull();
    expect(await new HttpEmployerService(cfg).publicJobs("nope")).toEqual([]);
    expect(calls.map((c) => c.url)).toEqual([`${BASE}/companies/nope`, `${BASE}/companies/nope/jobs`]);
  });
});

describe("HttpPlanService and HttpAdminService", () => {
  it("plans is GET /plans", async () => {
    reply = () => new Response("[]", { status: 200 });
    expect(await new HttpPlanService(cfg).plans()).toEqual([]);
    expect(calls[0]!.url).toBe(`${BASE}/plans`);
  });

  it("submitContact posts the message", async () => {
    reply = () => new Response(null, { status: 204 });
    const msg = { name: "A", email: "a@example.com", topic: "general" as const, job: null, message: "Hello there team", userId: null };
    await new HttpAdminService(cfg).submitContact(msg);
    expect(calls[0]).toMatchObject({ url: `${BASE}/contact`, method: "POST", body: msg });
  });
});
