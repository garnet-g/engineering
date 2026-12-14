import "server-only";
import { randomBytes } from "node:crypto";
import { MAX_ALERTS, type Alert, type AlertFrequency } from "@/contracts/alerts";
import type { FormState, Page } from "@/contracts/core";
import {
  DISCIPLINES,
  JOB_TYPES,
  LOCATIONS,
  type CityCount,
  type CompanyRef,
  type JobDetail,
  type JobFilters,
  type JobStatus,
  type JobSummary,
} from "@/contracts/jobs";
import type { JobService } from "@/contracts/services";
import { parseJobFilters, searchParamsRecord } from "@/features/jobs/filters";
import { mockNow } from "../clock";
import { SEED_ALERTS } from "../fixtures/engineer";
import { SAVED, SCENARIO_EXPIRED_SLUG, buildJobs } from "../fixtures/jobs";
import type { MockContext } from "../index";
import { getStore, registerSeed, type Store } from "../store";

const PER_PAGE = 12;
const SIMILAR = 4;
const DAY = 86_400_000;

registerSeed("jobs", (s) => {
  s.data["jobs"] = buildJobs(mockNow());
  s.data["jobs.saved"] = new Map(Object.entries(SAVED).map(([user, ids]) => [user, new Set(ids)]));
  s.data["jobs.removed"] = new Set<string>();
});

/** An alert as the store keeps it: with its owner. */
export type StoredAlert = Alert & { userId: string };

registerSeed("alerts", (s) => {
  const now = mockNow().getTime();
  s.data["alerts"] = SEED_ALERTS.map(
    (a): StoredAlert => ({
      id: a.id,
      userId: a.userId,
      filters: alertFilters(parseJobFilters(searchParamsRecord(new URLSearchParams(a.query)))),
      frequency: a.frequency,
      active: a.active,
      createdAt: new Date(now - a.daysAgo * DAY).toISOString(),
    }),
  );
});

/** Every stored alert (shared, mutable). For mock services and tests only. */
export function alertsInStore(s: Store): StoredAlert[] {
  return s.data["alerts"] as StoredAlert[];
}

/** Page and sort do not change which jobs an alert finds: they are stored as the defaults. */
function alertFilters(f: JobFilters): JobFilters {
  return { ...f, page: 1, sort: "newest" };
}

function alertView(a: StoredAlert): Alert {
  return { id: a.id, filters: { ...a.filters }, frequency: a.frequency, active: a.active, createdAt: a.createdAt };
}

function sameFilters(a: JobFilters, b: JobFilters): boolean {
  return (Object.keys(a) as (keyof JobFilters)[]).every((k) => a[k] === b[k]);
}

function alertRefused(message: string): FormState {
  return { status: "error", values: {}, errors: {}, formErrors: [message] };
}

export const ALERT_MESSAGES = {
  full: `You have ${MAX_ALERTS} alerts, the most you can keep. Delete one to add another.`,
  duplicate: "You already have an alert for this search.",
} as const;

const SAVED_PER_PAGE = 12;

/** The stored job records (shared, mutable). For mock services and tests only. */
export function jobsInStore(s: Store): JobDetail[] {
  return s.data["jobs"] as JobDetail[];
}

/** Ids of jobs taken down by moderation: their status reads "removed". */
export function removedJobIds(s: Store): Set<string> {
  return s.data["jobs.removed"] as Set<string>;
}

function savedMap(s: Store): Map<string, Set<string>> {
  return s.data["jobs.saved"] as Map<string, Set<string>>;
}

// Helpers live outside the class: every class method must be a JobService method (see endpoints.test).

function statusOf(ctx: MockContext, s: Store, job: JobDetail): JobStatus | "removed" {
  if (removedJobIds(s).has(job.id)) return "removed";
  if (job.slug === SCENARIO_EXPIRED_SLUG && ctx.flags.has("expired_job")) return "expired";
  return job.status;
}

function liveJobs(ctx: MockContext, s: Store): JobDetail[] {
  return jobsInStore(s)
    .filter((j) => statusOf(ctx, s, j) === "live")
    .sort((a, b) => Date.parse(b.postedAt) - Date.parse(a.postedAt));
}

function savedBy(s: Store, viewerId: string | null): ReadonlySet<string> {
  return (viewerId && savedMap(s).get(viewerId)) || new Set();
}

function summary(job: JobDetail, saved: ReadonlySet<string>): JobSummary {
  return {
    id: job.id,
    slug: job.slug,
    title: job.title,
    company: { ...job.company },
    location: job.location,
    remote: job.remote,
    type: job.type,
    discipline: job.discipline,
    salaryMin: job.salaryMin && { ...job.salaryMin },
    salaryMax: job.salaryMax && { ...job.salaryMax },
    postedAt: job.postedAt,
    expiresAt: job.expiresAt,
    saved: saved.has(job.id),
  };
}

function matches(job: JobDetail, f: JobFilters, now: Date): boolean {
  if (f.discipline && job.discipline !== DISCIPLINES[f.discipline]) return false;
  if ((f.location === "remote" || f.remote) && !job.remote) return false;
  if (f.location && f.location !== "remote" && job.location !== LOCATIONS[f.location]) return false;
  if (f.type && job.type !== JOB_TYPES[f.type]) return false;
  const top = job.salaryMax ?? job.salaryMin;
  const bottom = job.salaryMin ?? job.salaryMax;
  if (f.salaryMin && (!top || top.amount < f.salaryMin)) return false;
  if (f.salaryMax && (!bottom || bottom.amount > f.salaryMax)) return false;
  if (f.postedWithin && Date.parse(job.postedAt) < now.getTime() - f.postedWithin * DAY) return false;
  if (f.q) {
    const haystack = [job.title, job.company.name, job.discipline, job.location, ...job.skills].join(" ").toLowerCase();
    if (!f.q.toLowerCase().split(" ").every((word) => haystack.includes(word))) return false;
  }
  return true;
}

/**
 * Live jobs (the same rule as search: scenarios and take-downs applied), newest first, as summaries
 * with `saved` set for `viewerId`. For the other mock services (employer pages, counts).
 */
export function liveSummaries(ctx: MockContext, viewerId: string | null): JobSummary[] {
  const s = getStore();
  const saved = savedBy(s, viewerId);
  return liveJobs(ctx, s).map((j) => summary(j, saved));
}

function citySlug(city: string): string {
  return city.toLowerCase().replace(/\s+/g, "-");
}

export class MockJobService implements JobService {
  constructor(protected readonly ctx: MockContext) {}

  async search(filters: JobFilters, viewerId: string | null): Promise<Page<JobSummary>> {
    const s = getStore();
    const now = this.ctx.now();
    const jobs = this.ctx.flags.has("empty_lists") ? [] : liveJobs(this.ctx, s).filter((j) => matches(j, filters, now));
    if (filters.sort === "salary") {
      // Highest top of range first; unlisted salaries last; ties stay newest first (sort is stable).
      const top = (j: JobDetail) => (j.salaryMax ?? j.salaryMin)?.amount ?? -1;
      jobs.sort((a, b) => top(b) - top(a));
    }
    const pages = Math.max(1, Math.ceil(jobs.length / PER_PAGE));
    const page = Math.min(Math.max(1, Math.trunc(filters.page) || 1), pages);
    const saved = savedBy(s, viewerId);
    const items = jobs.slice((page - 1) * PER_PAGE, page * PER_PAGE).map((j) => summary(j, saved));
    return { items, page, perPage: PER_PAGE, total: jobs.length };
  }

  async get(slug: string, viewerId: string | null): Promise<JobDetail | null> {
    const s = getStore();
    const job = jobsInStore(s).find((j) => j.slug === slug);
    if (!job) return null;
    const status = statusOf(this.ctx, s, job);
    if (status !== "live" && status !== "expired" && status !== "closed") return null;
    const saved = savedBy(s, viewerId);
    const others = liveJobs(this.ctx, s).filter((j) => j.id !== job.id);
    const ranked = [...others.filter((j) => j.discipline === job.discipline), ...others.filter((j) => j.discipline !== job.discipline)];
    return {
      ...summary(job, saved),
      descriptionHtml: job.descriptionHtml,
      responsibilities: [...job.responsibilities],
      requirements: [...job.requirements],
      skills: [...job.skills],
      registrationRequired: job.registrationRequired,
      applicantCount: job.applicantCount,
      status,
      similar: ranked.slice(0, SIMILAR).map((j) => summary(j, saved)),
      questions: (job.questions ?? []).map((q) => ({ ...q })),
    };
  }

  async status(slug: string): Promise<JobStatus | "removed" | null> {
    const job = jobsInStore(getStore()).find((j) => j.slug === slug);
    return job ? statusOf(this.ctx, getStore(), job) : null;
  }

  async latest(n: number, viewerId: string | null): Promise<JobSummary[]> {
    if (this.ctx.flags.has("empty_lists")) return [];
    const s = getStore();
    const saved = savedBy(s, viewerId);
    return liveJobs(this.ctx, s)
      .slice(0, Math.max(0, n))
      .map((j) => summary(j, saved));
  }

  async cityCounts(): Promise<CityCount[]> {
    if (this.ctx.flags.has("empty_lists")) return [];
    const counts = new Map<string, number>();
    for (const j of liveJobs(this.ctx, getStore())) counts.set(j.location, (counts.get(j.location) ?? 0) + 1);
    return [...counts]
      .map(([city, count]) => ({ city, slug: citySlug(city), count }))
      .sort((a, b) => b.count - a.count || a.city.localeCompare(b.city));
  }

  async hiringCompanies(n: number): Promise<CompanyRef[]> {
    if (this.ctx.flags.has("empty_lists")) return [];
    const byCompany = new Map<string, { company: CompanyRef; count: number }>();
    for (const j of liveJobs(this.ctx, getStore())) {
      const entry = byCompany.get(j.company.slug) ?? { company: j.company, count: 0 };
      entry.count += 1;
      byCompany.set(j.company.slug, entry);
    }
    return [...byCompany.values()]
      .sort((a, b) => b.count - a.count || a.company.name.localeCompare(b.company.name))
      .slice(0, Math.max(0, n))
      .map((e) => ({ ...e.company }));
  }

  async toggleSaved(userId: string, jobId: string): Promise<{ saved: boolean } | null> {
    const s = getStore();
    const job = jobsInStore(s).find((j) => j.id === jobId);
    // Same visibility rule as the job page: only a live job can be saved.
    if (!job || statusOf(this.ctx, s, job) !== "live") return null;
    const map = savedMap(s);
    const mine = map.get(userId) ?? new Set<string>();
    map.set(userId, mine);
    if (mine.has(jobId)) {
      mine.delete(jobId);
      return { saved: false };
    }
    mine.add(jobId);
    return { saved: true };
  }

  async saved(userId: string, page: number): Promise<Page<JobSummary & { status: JobStatus }>> {
    const s = getStore();
    const ids = this.ctx.flags.has("empty_lists") ? [] : [...(savedMap(s).get(userId) ?? [])].reverse();
    const jobs = ids.map((id) => jobsInStore(s).find((j) => j.id === id)).filter((j): j is JobDetail => !!j);
    const pages = Math.max(1, Math.ceil(jobs.length / SAVED_PER_PAGE));
    const at = Math.min(Math.max(1, Math.trunc(page) || 1), pages);
    const items = jobs.slice((at - 1) * SAVED_PER_PAGE, at * SAVED_PER_PAGE).map((j) => {
      const st = statusOf(this.ctx, s, j);
      // Anything no longer public (taken down, back in draft) reads as closed.
      const status: JobStatus = st === "live" || st === "expired" ? st : "closed";
      return { ...summary(j, new Set([j.id])), status };
    });
    return { items, page: at, perPage: SAVED_PER_PAGE, total: jobs.length };
  }

  async unsave(userId: string, jobId: string): Promise<boolean> {
    return savedMap(getStore()).get(userId)?.delete(jobId) ?? false;
  }

  async alerts(userId: string): Promise<Alert[]> {
    if (this.ctx.flags.has("empty_lists")) return [];
    return alertsInStore(getStore())
      .filter((a) => a.userId === userId)
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
      .map(alertView);
  }

  async createAlert(userId: string, filters: JobFilters, frequency: AlertFrequency): Promise<Alert | FormState> {
    const all = alertsInStore(getStore());
    const mine = all.filter((a) => a.userId === userId);
    const clean = alertFilters(filters);
    if (mine.length >= MAX_ALERTS) return alertRefused(ALERT_MESSAGES.full);
    if (mine.some((a) => sameFilters(a.filters, clean))) return alertRefused(ALERT_MESSAGES.duplicate);
    const stored: StoredAlert = { id: `al-${randomBytes(6).toString("hex")}`, userId, filters: clean, frequency, active: true, createdAt: this.ctx.now().toISOString() };
    all.push(stored);
    return alertView(stored);
  }

  async toggleAlert(userId: string, alertId: string): Promise<Alert | null> {
    const a = alertsInStore(getStore()).find((x) => x.id === alertId && x.userId === userId);
    if (!a) return null;
    a.active = !a.active;
    return alertView(a);
  }

  async deleteAlert(userId: string, alertId: string): Promise<boolean> {
    const all = alertsInStore(getStore());
    const i = all.findIndex((x) => x.id === alertId && x.userId === userId);
    if (i < 0) return false;
    all.splice(i, 1);
    return true;
  }
}
