// @vitest-environment node
import { beforeEach, describe, expect, it } from "vitest";
import { MAX_ALERTS } from "@/contracts/alerts";
import { APPLICATION_STATUSES } from "@/contracts/applications";
import type { FormState } from "@/contracts/core";
import { DEFAULT_FILTERS, type JobFilters } from "@/contracts/jobs";
import { createMockServices } from "@/mock";
import { DEMO_ENGINEER, OTHER_ENGINEER } from "@/mock/fixtures/engineer";
import { EXPIRED_SLUG } from "@/mock/fixtures/jobs";
import { getStore, resetStore } from "@/mock/store";
import { applicationsInStore } from "./applications";
import { alertsInStore, removedJobIds } from "./jobs";

const services = (flags: string[] = []) => createMockServices({ flags: new Set(flags) as never, now: () => new Date() });
const filters = (f: Partial<JobFilters>): JobFilters => ({ ...DEFAULT_FILTERS, ...f });

beforeEach(() => resetStore());

describe("ApplicationService.get (E05)", () => {
  it("returns the engineer's own application with interview and conversation, never notes", async () => {
    const a = await services().applications.get(DEMO_ENGINEER, "a-seed-geotech");
    expect(a).toMatchObject({ id: "a-seed-geotech", status: "interview", notes: [] });
    expect(a!.timeline.map((t) => t.status)).toEqual(["submitted", "viewed", "shortlisted", "interview"]);
    expect(a!.interview).toMatchObject({ applicationId: "a-seed-geotech", mode: "in_person", status: "accepted" });
    expect(a!.thread).toMatchObject({ id: "t-seed-geotech", with: "Kilele Construction", unread: 1 });
    expect(a!.engineer).not.toHaveProperty("own");
  });

  it("other users application is 404: someone else's or an unknown id is null", async () => {
    const s = services();
    expect(await s.applications.get(DEMO_ENGINEER, "a-seed-amina")).toBeNull();
    expect(await s.applications.get(OTHER_ENGINEER, "a-seed-geotech")).toBeNull();
    expect(await s.applications.get(DEMO_ENGINEER, "nope")).toBeNull();
    expect(await s.applications.get(OTHER_ENGINEER, "a-seed-amina")).toMatchObject({ coverLetter: "Private to Amina." });
  });
});

describe("ApplicationService.withdraw", () => {
  it("withdraws an open application once, adds a timeline step, and repeating changes nothing", async () => {
    const s = services();
    const first = await s.applications.withdraw(DEMO_ENGINEER, "a-seed-roads");
    expect(first?.status).toBe("withdrawn");
    expect(first!.timeline.map((t) => t.status)).toEqual(["submitted", "withdrawn"]);
    const again = await s.applications.withdraw(DEMO_ENGINEER, "a-seed-roads");
    expect(again!.timeline).toHaveLength(2);
    expect(again!.status).toBe("withdrawn");
  });

  it("a rejected (final) application is returned unchanged", async () => {
    const r = await services().applications.withdraw(DEMO_ENGINEER, "a-seed-network");
    expect(r?.status).toBe("rejected");
    const stored = applicationsInStore(getStore()).find((a) => a.id === "a-seed-network")!;
    expect(stored.timeline.at(-1)!.status).toBe("rejected");
  });

  it("someone else's application cannot be withdrawn (null, untouched)", async () => {
    expect(await services().applications.withdraw(DEMO_ENGINEER, "a-seed-amina")).toBeNull();
    expect(applicationsInStore(getStore()).find((a) => a.id === "a-seed-amina")!.status).toBe("submitted");
  });
});

describe("ApplicationService.dashboard (E01)", () => {
  it("has completeness, matching jobs not yet applied for, every status count, interviews and unread threads", async () => {
    const d = await services().applications.dashboard(DEMO_ENGINEER);
    expect(d.completeness.percent).toBe(100);
    expect(d.matches.length).toBeGreaterThan(0);
    expect(d.matches.length).toBeLessThanOrEqual(3);
    for (const m of d.matches) {
      expect(m.discipline).toBe("Civil");
      expect(m.why).toMatch(/^Matches your profile: Civil role/);
    }
    const applied = applicationsInStore(getStore()).filter((a) => a.userId === DEMO_ENGINEER).map((a) => a.jobId);
    expect(d.matches.some((m) => applied.includes(m.id))).toBe(false);
    expect(Object.keys(d.statusCounts).sort()).toEqual([...APPLICATION_STATUSES].sort());
    expect(d.statusCounts).toMatchObject({ submitted: 1, viewed: 1, shortlisted: 1, interview: 1, rejected: 1, hired: 0, withdrawn: 0 });
    expect(d.interviews.map((i) => i.id)).toEqual(["i-seed-geotech"]);
    expect(d.unreadThreads.map((t) => t.id)).toEqual(["t-seed-geotech", "t-seed-qs"]);
  });

  it("another engineer sees only their own", async () => {
    const d = await services().applications.dashboard(OTHER_ENGINEER);
    expect(d.statusCounts.submitted).toBe(1);
    expect(d.interviews).toEqual([]);
    expect(d.unreadThreads).toEqual([]);
  });

  it("empty_lists: nothing but the completeness", async () => {
    const d = await services(["empty_lists"]).applications.dashboard(DEMO_ENGINEER);
    expect(d.matches).toEqual([]);
    expect(Object.values(d.statusCounts).every((n) => n === 0)).toBe(true);
    expect(d.interviews).toEqual([]);
    expect(d.unreadThreads).toEqual([]);
  });
});

describe("JobService.saved and unsave (E06)", () => {
  it("lists saved jobs newest save first, with status; expired and taken-down jobs are marked", async () => {
    const s = services();
    const page = await s.jobs.saved(DEMO_ENGINEER, 1);
    expect(page.total).toBe(3);
    expect(page.items.map((j) => j.id)).toEqual(["j-122", "j-109", "j-128"]);
    expect(page.items.every((j) => j.saved)).toBe(true);
    expect(page.items.find((j) => j.slug === EXPIRED_SLUG)!.status).toBe("expired");
    removedJobIds(getStore()).add("j-122");
    expect((await s.jobs.saved(DEMO_ENGINEER, 1)).items[0]!.status).toBe("closed");
  });

  it("clamps the page and keeps users apart", async () => {
    expect((await services().jobs.saved(DEMO_ENGINEER, 99)).page).toBe(1);
    expect((await services().jobs.saved(OTHER_ENGINEER, 1)).items.map((j) => j.id)).toEqual(["j-124"]);
  });

  it("unsave removes even an expired job, and is harmless to repeat", async () => {
    const s = services();
    expect(await s.jobs.unsave(DEMO_ENGINEER, "j-128")).toBe(true);
    expect(await s.jobs.unsave(DEMO_ENGINEER, "j-128")).toBe(false);
    expect(await s.jobs.unsave(DEMO_ENGINEER, "j-124")).toBe(false); // Amina's saved job: untouched
    expect((await s.jobs.saved(OTHER_ENGINEER, 1)).total).toBe(1);
    expect((await s.jobs.saved(DEMO_ENGINEER, 1)).total).toBe(2);
  });

  it("empty_lists: none", async () => {
    expect((await services(["empty_lists"]).jobs.saved(DEMO_ENGINEER, 1)).items).toEqual([]);
  });
});

describe("JobService alerts (E07)", () => {
  it("lists only the user's alerts, newest first", async () => {
    const mine = await services().jobs.alerts(DEMO_ENGINEER);
    expect(mine.map((a) => a.id)).toEqual(["al-seed-civil-nairobi", "al-seed-structural"]);
    expect(mine[0]!.filters).toMatchObject({ discipline: "civil", location: "nairobi", page: 1, sort: "newest" });
    expect(mine.some((a) => "userId" in a)).toBe(false);
  });

  it("creates an active alert with page and sort reset; refuses the same search twice", async () => {
    const s = services();
    const a = await s.jobs.createAlert(DEMO_ENGINEER, filters({ q: "bridges", page: 7, sort: "salary" }), "weekly");
    expect(a).toMatchObject({ active: true, frequency: "weekly", filters: { q: "bridges", page: 1, sort: "newest" } });
    const dup = (await s.jobs.createAlert(DEMO_ENGINEER, filters({ q: "bridges" }), "daily")) as FormState;
    expect(dup.formErrors).toEqual(["You already have an alert for this search."]);
  });

  it(`caps alerts at ${MAX_ALERTS} per user`, async () => {
    const s = services();
    for (let i = alertsInStore(getStore()).filter((a) => a.userId === DEMO_ENGINEER).length; i < MAX_ALERTS; i++) {
      expect(await s.jobs.createAlert(DEMO_ENGINEER, filters({ q: `word${i}` }), "daily")).toHaveProperty("id");
    }
    const over = (await s.jobs.createAlert(DEMO_ENGINEER, filters({ q: "one more" }), "daily")) as FormState;
    expect(over.formErrors[0]).toMatch(/the most you can keep/);
    expect((await s.jobs.alerts(DEMO_ENGINEER)).length).toBe(MAX_ALERTS);
    // Another engineer is not affected by this one's cap.
    expect(await s.jobs.createAlert(OTHER_ENGINEER, filters({ q: "one more" }), "daily")).toHaveProperty("id");
  });

  it("toggle and delete of another users alert return null", async () => {
    const s = services();
    expect(await s.jobs.toggleAlert(DEMO_ENGINEER, "al-seed-amina")).toBeNull();
    expect(await s.jobs.deleteAlert(DEMO_ENGINEER, "al-seed-amina")).toBe(false);
    expect(await s.jobs.toggleAlert(DEMO_ENGINEER, "no-such")).toBeNull();
    expect(alertsInStore(getStore()).find((a) => a.id === "al-seed-amina")).toMatchObject({ active: true });
  });

  it("toggles and deletes the user's own alert", async () => {
    const s = services();
    expect((await s.jobs.toggleAlert(DEMO_ENGINEER, "al-seed-civil-nairobi"))?.active).toBe(false);
    expect((await s.jobs.toggleAlert(DEMO_ENGINEER, "al-seed-civil-nairobi"))?.active).toBe(true);
    expect(await s.jobs.deleteAlert(DEMO_ENGINEER, "al-seed-civil-nairobi")).toBe(true);
    expect(await s.jobs.deleteAlert(DEMO_ENGINEER, "al-seed-civil-nairobi")).toBe(false);
  });
});
