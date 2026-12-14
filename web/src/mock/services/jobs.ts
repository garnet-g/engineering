import "server-only";
import type { Page } from "@/contracts/core";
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
import { mockNow } from "../clock";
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
}
