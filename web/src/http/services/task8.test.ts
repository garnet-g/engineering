// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HttpApplicationService } from "./applications";
import { HttpProfileService } from "./profiles";
import { HttpUploadService } from "./uploads";

const BASE = "https://api.example.test";
type Call = { url: string; method: string; auth: string | null; body: unknown };
let calls: Call[];
let reply: () => Response;
const json = (body: unknown, status = 200) => () => new Response(JSON.stringify(body), { status });

beforeEach(() => {
  calls = [];
  reply = json({ ok: true });
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    const headers = new Headers(init.headers);
    calls.push({ url, method: init.method ?? "GET", auth: headers.get("authorization"), body: init.body ? JSON.parse(String(init.body)) : undefined });
    return reply();
  });
});
afterEach(() => vi.unstubAllGlobals());

const cfg = { baseUrl: BASE, token: "user-sid" };

describe("HttpUploadService", () => {
  it("signs with the user's token and never sends a user id", async () => {
    reply = json({ url: "https://storage.example/x", fields: {}, key: "up_x" });
    const req = { kind: "cv" as const, filename: "cv.pdf", size: 10, contentType: "application/pdf" };
    expect(await new HttpUploadService(cfg).sign("u-1", req)).toMatchObject({ key: "up_x" });
    expect(calls).toEqual([{ url: `${BASE}/uploads`, method: "POST", auth: "Bearer user-sid", body: req }]);
  });

  it("a 422 is { error }; 404 on get or signedUrl is null; keys are encoded", async () => {
    reply = json({ error: "This file is larger than 10 MB." }, 422);
    expect(await new HttpUploadService(cfg).sign("u-1", { kind: "cv", filename: "a.pdf", size: 1, contentType: "application/pdf" })).toEqual({ error: "This file is larger than 10 MB." });
    reply = () => new Response("", { status: 404 });
    expect(await new HttpUploadService(cfg).get("../x")).toBeNull();
    expect(await new HttpUploadService(cfg).signedUrl("up_k")).toBeNull();
    expect(calls[1]!.url).toBe(`${BASE}/uploads/..%2Fx`);
    expect(calls[2]!.url).toBe(`${BASE}/uploads/up_k/signed-url`);
  });
});

describe("HttpProfileService (owner)", () => {
  it("saves a step with PUT and maps 422 to field errors", async () => {
    reply = json({ errors: { headline: ["Enter a headline."] } }, 422);
    const r = await new HttpProfileService(cfg).saveStep("u-1", "basics", { headline: "", discipline: "Civil", subDiscipline: null, yearsExperience: null, location: "Nairobi", bio: null });
    expect(r).toEqual({ status: "error", values: {}, errors: { headline: ["Enter a headline."] }, formErrors: [] });
    expect(calls[0]).toMatchObject({ url: `${BASE}/me/profile/steps/basics`, method: "PUT", auth: "Bearer user-sid" });
  });

  it("a server failure is not turned into a form error", async () => {
    reply = json({ message: "boom" }, 500);
    await expect(new HttpProfileService(cfg).getOwn()).rejects.toMatchObject({ status: 500 });
  });
});

describe("HttpApplicationService", () => {
  it("applies with POST; 409 is a form error; forJob 404 is null", async () => {
    reply = json({ message: "You have already applied for this job." }, 409);
    const r = await new HttpApplicationService(cfg).apply("u-1", "a b", { cvKey: null, coverLetter: "", answers: {} });
    expect(r).toEqual({ status: "error", values: {}, errors: {}, formErrors: ["You have already applied for this job."] });
    expect(calls[0]).toMatchObject({ url: `${BASE}/jobs/a%20b/applications`, method: "POST", body: { cvKey: null, coverLetter: "", answers: {} } });
    reply = () => new Response("", { status: 404 });
    expect(await new HttpApplicationService(cfg).forJob("u-1", "x")).toBeNull();
    reply = json({ items: [], page: 1, perPage: 10, total: 0 });
    await new HttpApplicationService(cfg).myApplications("u-1", "shortlisted", 2);
    expect(calls.at(-1)!.url).toBe(`${BASE}/me/applications?page=2&status=shortlisted`);
  });
});
