import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_FILTERS, type JobDetail, type JobFilters } from "@/contracts/jobs";
import { COMPANIES } from "../fixtures/companies";
import { EXPIRED_SLUG, SCENARIO_EXPIRED_SLUG, UNVERIFIED_COMPANY } from "../fixtures/jobs";
import type { ScenarioFlag } from "../scenarios";
import { getStore, resetStore } from "../store";
import { MockJobService, jobsInStore } from "./jobs";

const NOW = new Date("2026-12-14T09:00:00Z");
const svc = (...flags: ScenarioFlag[]) => new MockJobService({ flags: new Set(flags), now: () => NOW });
const f = (over: Partial<JobFilters> = {}): JobFilters => ({ ...DEFAULT_FILTERS, ...over });
const LIVE_SLUG = "electrical-design-engineer-savanna-grid";

function all(): JobDetail[] {
  return jobsInStore(getStore());
}
const live = () => all().filter((j) => j.status === "live");
const byStatus = (s: JobDetail["status"]) => all().find((j) => j.status === s)!;

// Fixture dates are relative to the mock clock at seed time; freeze it so they line up with NOW.
beforeEach(() => {
  vi.stubEnv("MOCK_NOW", NOW.toISOString());
  resetStore();
});
afterEach(() => vi.unstubAllEnvs());

describe("fixtures", () => {
  it("has at least 24 jobs across 8 fictional employers, 4 disciplines and 5 cities plus remote", () => {
    expect(all().length).toBeGreaterThanOrEqual(24);
    expect(new Set(all().map((j) => j.company.slug)).size).toBe(8);
    expect(Object.keys(COMPANIES)).toHaveLength(8);
    expect(new Set(all().map((j) => j.discipline))).toEqual(new Set(["Civil", "Electrical", "Mechanical", "Software"]));
    const places = new Set(all().map((j) => j.location));
    expect(places.has("Remote")).toBe(true);
    expect([...places].filter((p) => p !== "Remote").length).toBeGreaterThanOrEqual(5);
  });

  it("has one expired, one draft, one pending_review and one unverified employer", () => {
    for (const s of ["expired", "draft", "pending_review"] as const) expect(all().filter((j) => j.status === s)).toHaveLength(1);
    expect(all().find((j) => j.slug === EXPIRED_SLUG)?.status).toBe("expired");
    expect(Object.values(COMPANIES).filter((c) => !c.verified).map((c) => c.slug)).toEqual([UNVERIFIED_COMPANY]);
  });

  it("keeps the Flask ids and slugs, salaries in KES per month", () => {
    const j = all().find((x) => x.slug === LIVE_SLUG)!;
    expect(j.id).toBe("j-109");
    expect(j.salaryMin).toEqual({ amount: 220000, currency: "KES" });
    expect(all()[0]!.slug).toBe(SCENARIO_EXPIRED_SLUG);
    expect(all()[0]!.id).toBe("j-101");
  });
});

describe("search", () => {
  it("lists live jobs only, 12 a page, with a computed total", async () => {
    const p = await svc().search(f(), null);
    expect(p.total).toBe(live().length);
    expect(p.items).toHaveLength(12);
    expect(p.perPage).toBe(12);
  });

  it("filters by discipline (civil gives only Civil titles)", async () => {
    const p = await svc().search(f({ discipline: "civil" }), null);
    const civil = live().filter((j) => j.discipline === "Civil").map((j) => j.title);
    expect(p.items.map((j) => j.title).sort()).toEqual(civil.sort());
    expect(p.items.every((j) => j.discipline === "Civil")).toBe(true);
  });

  it("combines discipline and remote location", async () => {
    const p = await svc().search(f({ discipline: "software", location: "remote" }), null);
    expect(p.items.length).toBeGreaterThan(0);
    expect(p.items.every((j) => j.remote && j.discipline === "Software")).toBe(true);
  });

  it("matches every word of q against title, employer, skills", async () => {
    expect((await svc().search(f({ q: "watergems" }), null)).items.map((j) => j.title)).toContain("Water Network Engineer");
    expect(new Set((await svc().search(f({ q: "tembo" }), null)).items.map((j) => j.title))).toEqual(
      new Set(["Mechanical Maintenance Engineer", "Rolling Stock Reliability Engineer", "Train Control Software Engineer"]),
    );
  });

  it("sorts by salary, highest top of range first", async () => {
    expect((await svc().search(f({ sort: "salary" }), null)).items[0]!.title).toBe("Senior Structural Engineer");
  });

  it("filters by salary range and posted within", async () => {
    const rich = await svc().search(f({ salaryMin: 300_000 }), null);
    expect(rich.items.every((j) => (j.salaryMax ?? j.salaryMin)!.amount >= 300_000)).toBe(true);
    const cheap = await svc().search(f({ salaryMax: 90_000 }), null);
    expect(cheap.items.every((j) => (j.salaryMin ?? j.salaryMax)!.amount <= 90_000)).toBe(true);
    const today = await svc().search(f({ postedWithin: 1 }), null);
    expect(today.items.length).toBeGreaterThan(0);
    expect(today.items.every((j) => NOW.getTime() - Date.parse(j.postedAt) <= 86_400_000)).toBe(true);
  });

  it("clamps a page past the end to the last page", async () => {
    const p = await svc().search(f({ page: 100_000 }), null);
    expect(p.page).toBe(Math.ceil(live().length / 12));
    expect(p.items.length).toBeGreaterThan(0);
  });

  it("hides expired, draft and pending jobs", async () => {
    const titles = (await svc().search(f({ page: 1 }), null)).total;
    expect(titles).toBe(live().length);
    expect((await svc().search(f({ q: "drainage" }), null)).total).toBe(0);
  });

  it("sets saved for the viewer only", async () => {
    const mine = await svc().search(f({ discipline: "electrical" }), "u-eng-wanjiru");
    expect(mine.items.find((j) => j.id === "j-109")?.saved).toBe(true);
    const anon = await svc().search(f({ discipline: "electrical" }), null);
    expect(anon.items.some((j) => j.saved)).toBe(false);
  });

  it("empty_lists scenario returns nothing", async () => {
    expect((await svc("empty_lists").search(f(), null)).total).toBe(0);
  });

  it("returns copies, not the stored objects", async () => {
    const p = await svc().search(f(), null);
    p.items[0]!.title = "changed";
    expect(all().some((j) => j.title === "changed")).toBe(false);
  });
});

describe("get and status", () => {
  it("returns a live job with 4 similar live jobs, same discipline first", async () => {
    const j = (await svc().get(LIVE_SLUG, null))!;
    expect(j.title).toBe("Electrical Design Engineer");
    expect(j.similar).toHaveLength(4);
    expect(j.similar.every((s) => s.discipline === "Electrical" && s.id !== j.id)).toBe(true);
  });

  it("returns null for draft job", async () => {
    expect(await svc().get(byStatus("draft").slug, null)).toBeNull();
  });

  it("returns null for pending_review and unknown jobs", async () => {
    expect(await svc().get(byStatus("pending_review").slug, null)).toBeNull();
    expect(await svc().get("no-such-role", null)).toBeNull();
  });

  it("returns the expired job so the gone page can show it", async () => {
    expect((await svc().get(EXPIRED_SLUG, null))?.status).toBe("expired");
  });

  it("status reports each job and null for unknown", async () => {
    expect(await svc().status(LIVE_SLUG)).toBe("live");
    expect(await svc().status(EXPIRED_SLUG)).toBe("expired");
    expect(await svc().status(byStatus("draft").slug)).toBe("draft");
    expect(await svc().status("nope")).toBeNull();
  });

  it("expired_job scenario expires the first fixture job", async () => {
    expect(await svc().status(SCENARIO_EXPIRED_SLUG)).toBe("live");
    expect(await svc("expired_job").status(SCENARIO_EXPIRED_SLUG)).toBe("expired");
    expect((await svc("expired_job").get(SCENARIO_EXPIRED_SLUG, null))?.status).toBe("expired");
    const civil = await svc("expired_job").search(f({ discipline: "civil" }), null);
    expect(civil.items.map((j) => j.slug)).not.toContain(SCENARIO_EXPIRED_SLUG);
  });
});

describe("home data", () => {
  it("latest gives the newest live jobs", async () => {
    const l = await svc().latest(8, null);
    expect(l).toHaveLength(8);
    const times = l.map((j) => Date.parse(j.postedAt));
    expect([...times].sort((a, b) => b - a)).toEqual(times);
    expect(await svc().latest(0, null)).toEqual([]);
    expect(await svc().latest(-1, null)).toEqual([]);
  });

  it("latest sets saved for the viewer only", async () => {
    const first = (await svc().latest(8, "u-eng-wanjiru")).find((j) => !j.saved)!;
    await svc().toggleSaved("u-eng-wanjiru", first.id);
    expect((await svc().latest(8, "u-eng-wanjiru")).find((j) => j.id === first.id)?.saved).toBe(true);
    expect((await svc().latest(8, null)).some((j) => j.saved)).toBe(false);
  });

  it("cityCounts counts live jobs per location, largest first", async () => {
    const counts = await svc().cityCounts();
    const nairobi = live().filter((j) => j.location === "Nairobi").length;
    expect(counts[0]).toEqual({ city: "Nairobi", slug: "nairobi", count: nairobi });
    expect(counts.reduce((n, c) => n + c.count, 0)).toBe(live().length);
    expect(counts.find((c) => c.city === "Remote")?.slug).toBe("remote");
  });

  it("hiringCompanies ranks employers by live jobs", async () => {
    const h = await svc().hiringCompanies(6);
    expect(h).toHaveLength(6);
    const n = (slug: string) => live().filter((j) => j.company.slug === slug).length;
    for (let i = 1; i < h.length; i++) expect(n(h[i - 1]!.slug)).toBeGreaterThanOrEqual(n(h[i]!.slug));
  });
});

describe("toggleSaved", () => {
  it("toggles a live job", async () => {
    expect(await svc().toggleSaved("u-eng-wanjiru", "j-101")).toEqual({ saved: true });
    expect((await svc().get(SCENARIO_EXPIRED_SLUG, "u-eng-wanjiru"))?.saved).toBe(true);
    expect(await svc().toggleSaved("u-eng-wanjiru", "j-101")).toEqual({ saved: false });
  });

  it("refuses draft, pending_review, expired and unknown jobs", async () => {
    for (const id of [byStatus("draft").id, byStatus("pending_review").id, byStatus("expired").id, "j-999"]) {
      expect(await svc().toggleSaved("u-eng-wanjiru", id)).toBeNull();
    }
  });

  it("refuses a job the expired_job scenario has expired", async () => {
    expect(await svc("expired_job").toggleSaved("u-eng-wanjiru", "j-101")).toBeNull();
  });
});
