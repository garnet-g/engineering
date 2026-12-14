// @vitest-environment node
import { beforeEach, describe, expect, it } from "vitest";
import { createMockServices } from "@/mock";
import { COMPANIES } from "../fixtures/companies";
import { EXPIRED_SLUG } from "../fixtures/jobs";
import { getStore, resetStore } from "../store";
import { jobsInStore } from "./jobs";

const svc = (flags: string[] = []) => createMockServices({ flags: new Set(flags) as never, now: () => new Date() }).employers;
const liveFor = (slug: string) => jobsInStore(getStore()).filter((j) => j.company.slug === slug && j.status === "live");

beforeEach(() => resetStore());

describe("MockEmployerService.directory", () => {
  it("lists every employer by name with its live job count", async () => {
    const page = await svc().directory("", 1);
    expect(page.total).toBe(Object.keys(COMPANIES).length);
    const names = page.items.map((c) => c.name);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)));
    for (const c of page.items) expect(c.openJobs).toBe(liveFor(c.slug).length);
  });

  it("searches name and industry, every word, case-insensitive", async () => {
    expect((await svc().directory("MARA", 1)).items.map((c) => c.slug)).toEqual(["mara-structures"]);
    const energy = await svc().directory("energy", 1);
    expect(energy.items.map((c) => c.slug)).toContain("jua-energy");
    expect((await svc().directory("mara rail", 1)).total).toBe(0);
  });

  it.each(["<script>", "%00", "\u0000", "x".repeat(5000), "   "])("odd query %j never throws", async (q) => {
    const page = await svc().directory(q, 1);
    expect(page.page).toBe(1);
  });

  it("clamps the page to 1..last", async () => {
    for (const n of [0, -3, 999999, Number.NaN]) expect((await svc().directory("", n)).page).toBe(1);
  });

  it("empty_lists scenario gives no employers", async () => {
    expect((await svc(["empty_lists"]).directory("", 1)).total).toBe(0);
  });
});

describe("MockEmployerService.getPublic and publicJobs", () => {
  it("returns the company, with an unverified one marked so", async () => {
    const mara = await svc().getPublic("mara-structures");
    expect(mara).toMatchObject({ slug: "mara-structures", name: "Mara Structures", verified: true });
    expect(mara!.about.length).toBeGreaterThan(20);
    expect((await svc().getPublic("maji-works"))!.verified).toBe(false);
  });

  it.each(["no-such-company", "", "../x", 7 as unknown as string])("unknown slug %j is null", async (slug) => {
    expect(await svc().getPublic(slug)).toBeNull();
    expect(await svc().publicJobs(slug)).toEqual([]);
  });

  it("lists only live jobs, newest first, with saved for the viewer", async () => {
    const jobs = await svc().publicJobs("kilele-construction", "u-eng-wanjiru");
    expect(jobs.map((j) => j.slug)).not.toContain(EXPIRED_SLUG);
    expect(jobs.length).toBe(liveFor("kilele-construction").length);
    const times = jobs.map((j) => Date.parse(j.postedAt));
    expect(times).toEqual([...times].sort((a, b) => b - a));
    // The demo engineer saved j-109 (Savanna Grid).
    const grid = await svc().publicJobs("savanna-grid", "u-eng-wanjiru");
    expect(grid.find((j) => j.id === "j-109")?.saved).toBe(true);
    expect((await svc().publicJobs("savanna-grid")).find((j) => j.id === "j-109")?.saved).toBe(false);
  });

  it("does not list drafts or jobs waiting for review", async () => {
    const all = (await Promise.all(Object.keys(COMPANIES).map((s) => svc().publicJobs(s)))).flat();
    const hidden = jobsInStore(getStore()).filter((j) => j.status === "draft" || j.status === "pending_review");
    expect(hidden.length).toBeGreaterThan(0);
    for (const h of hidden) expect(all.map((j) => j.id)).not.toContain(h.id);
  });
});
