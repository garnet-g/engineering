// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_FILTERS } from "@/contracts/jobs";
import { HttpApplicationService } from "./applications";
import { HttpJobService } from "./jobs";

const BASE = "https://api.example.test";
type Call = { url: string; method: string; auth: string | null; body: unknown };
let calls: Call[];
let reply: () => Response;
const json = (body: unknown, status = 200) => () => new Response(JSON.stringify(body), { status });
const empty = (status: number) => () => new Response(null, { status });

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

describe("HttpApplicationService (engineer area)", () => {
  it("get, withdraw and dashboard use the session token, never a user id; 404 is null", async () => {
    const s = new HttpApplicationService(cfg);
    reply = json({ id: "a1" });
    expect(await s.get("u-1", "a/1")).toEqual({ id: "a1" });
    expect(await s.withdraw("u-1", "a1")).toEqual({ id: "a1" });
    await s.dashboard();
    expect(calls.map((c) => [c.method, c.url, c.auth])).toEqual([
      ["GET", `${BASE}/me/applications/a%2F1`, "Bearer user-sid"],
      ["POST", `${BASE}/me/applications/a1/withdraw`, "Bearer user-sid"],
      ["GET", `${BASE}/me/dashboard`, "Bearer user-sid"],
    ]);
    expect(JSON.stringify(calls)).not.toContain("u-1");
    reply = empty(404);
    expect(await s.get("u-1", "theirs")).toBeNull();
    expect(await s.withdraw("u-1", "theirs")).toBeNull();
  });
});

describe("HttpJobService (saved jobs and alerts)", () => {
  it("saved and unsave", async () => {
    const s = new HttpJobService(cfg);
    reply = json({ items: [], page: 1, perPage: 12, total: 0 });
    await s.saved("u-1", -4);
    reply = json({ removed: true });
    expect(await s.unsave("u-1", "j-1")).toBe(true);
    reply = empty(404);
    expect(await s.unsave("u-1", "j-1")).toBe(false);
    expect(calls.slice(0, 2).map((c) => [c.method, c.url])).toEqual([
      ["GET", `${BASE}/me/saved-jobs?page=1`],
      ["DELETE", `${BASE}/me/saved-jobs/j-1`],
    ]);
  });

  it("alerts: create sends the parsed filters with page and sort reset; 409 is a form error; toggle and delete 404 mean not theirs", async () => {
    const s = new HttpJobService(cfg);
    reply = json({ id: "al1" });
    await s.createAlert("u-1", { ...DEFAULT_FILTERS, q: "pumps", page: 5, sort: "salary" }, "weekly");
    expect(calls[0]).toMatchObject({ method: "POST", url: `${BASE}/me/alerts`, body: { filters: { ...DEFAULT_FILTERS, q: "pumps" }, frequency: "weekly" } });
    reply = json({ message: "You already have an alert for this search." }, 409);
    expect(await s.createAlert("u-1", DEFAULT_FILTERS, "daily")).toMatchObject({ status: "error", formErrors: ["You already have an alert for this search."] });
    reply = empty(204);
    expect(await s.deleteAlert("u-1", "al1")).toBe(true);
    reply = empty(404);
    expect(await s.deleteAlert("u-1", "al1")).toBe(false);
    expect(await s.toggleAlert("u-1", "al 1")).toBeNull();
    expect(calls.at(-1)).toMatchObject({ method: "POST", url: `${BASE}/me/alerts/al%201/toggle` });
  });
});
