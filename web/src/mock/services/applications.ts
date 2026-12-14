import "server-only";
import { randomBytes } from "node:crypto";
import {
  APPLICATION_STATUSES,
  APPLICATIONS_PER_PAGE,
  canWithdraw,
  DASHBOARD_MATCHES,
  MAX_ANSWER,
  MAX_COVER_LETTER,
  MIN_COMPLETENESS_TO_APPLY,
  type Application,
  type ApplicationDetail,
  type ApplicationStatus,
  type ApplyInput,
  type EngineerDashboard,
  type JobMatch,
} from "@/contracts/applications";
import type { FormState, Page } from "@/contracts/core";
import type { JobSummary } from "@/contracts/jobs";
import type { Interview, ThreadSummary } from "@/contracts/messaging";
import type { EngineerProfile } from "@/contracts/profiles";
import type { ApplicationService } from "@/contracts/services";
import { mockNow } from "../clock";
import { SEED_APPLICATIONS } from "../fixtures/engineer";
import type { MockContext } from "../index";
import { getStore, registerSeed, type Store } from "../store";
import { usersInStore } from "./auth";
import { jobsInStore, liveSummaries, MockJobService } from "./jobs";
import { interviewsInStore, threadsInStore, type StoredInterview, type StoredThread } from "./messaging";
import { MockProfileService, profilesInStore, snapshotOf } from "./profiles";
import { filesInStore, MockUploadService } from "./uploads";

/** An application as the store keeps it: the engineer's view is built from it on every read. */
export type StoredApplication = {
  id: string;
  userId: string;
  jobId: string;
  job: JobSummary;
  engineer: EngineerProfile;
  status: ApplicationStatus;
  coverLetter: string;
  cvKey: string | null;
  cvName: string | null;
  answers: Record<string, string>;
  timeline: { status: ApplicationStatus; at: string }[];
  appliedAt: string;
};

const DAY = 86_400_000;

registerSeed("applications", (s) => {
  const now = mockNow().getTime();
  const jobs = jobsInStore(s);
  const profiles = [...profilesInStore(s).values()];
  const seeded: StoredApplication[] = [];
  for (const a of SEED_APPLICATIONS) {
    const job = jobs.find((j) => j.id === a.jobId);
    const profile = profiles.find((p) => p.handle === a.handle);
    if (!job || !profile) continue;
    const timeline = a.steps.map(([status, daysAgo]) => ({ status, at: new Date(now - daysAgo * DAY).toISOString() }));
    seeded.push({
      id: a.id,
      userId: a.userId,
      jobId: job.id,
      job: summaryOf(job),
      engineer: snapshotOf(profile),
      status: timeline.at(-1)!.status,
      coverLetter: a.coverLetter,
      cvKey: null,
      cvName: null,
      answers: {},
      timeline,
      appliedAt: timeline[0]!.at,
    });
  }
  s.data["applications"] = seeded;
});

/** Every stored application (shared, mutable). For mock services and tests only. */
export function applicationsInStore(s: Store): StoredApplication[] {
  return s.data["applications"] as StoredApplication[];
}

// Helpers live outside the class: every class method must be an ApplicationService method (see endpoints.test).

function refuse(message: string, field?: string): FormState {
  return field
    ? { status: "error", values: {}, errors: { [field]: [message] }, formErrors: [] }
    : { status: "error", values: {}, errors: {}, formErrors: [message] };
}

export const APPLY_MESSAGES = {
  notLive: "This job is no longer taking applications.",
  duplicate: "You have already applied for this job.",
  unverified: "Verify your email address before you apply.",
  incomplete: `Your profile must be at least ${MIN_COMPLETENESS_TO_APPLY} percent complete before you apply.`,
  cv: "Choose your CV again.",
} as const;

function summaryOf(j: JobSummary): JobSummary {
  const { id, slug, title, company, location, remote, type, discipline, salaryMin, salaryMax, postedAt, expiresAt } = j;
  return structuredClone({ id, slug, title, company, location, remote, type, discipline, salaryMin, salaryMax, postedAt, expiresAt, saved: false });
}

/** The engineer's copy: no employer notes, and a CV link only they can open. */
async function view(ctx: MockContext, a: StoredApplication): Promise<Application> {
  const signedUrl = a.cvKey ? await new MockUploadService(ctx).signedUrl(a.cvKey, a.userId) : null;
  return {
    id: a.id,
    job: structuredClone(a.job),
    engineer: structuredClone(a.engineer),
    status: a.status,
    coverLetter: a.coverLetter,
    cv: a.cvKey && a.cvName ? { name: a.cvName, signedUrl } : null,
    answers: { ...a.answers },
    notes: [],
    timeline: a.timeline.map((t) => ({ ...t })),
    appliedAt: a.appliedAt,
  };
}

/** The interview as a page sees it, with the job of its application. */
function interviewView(i: StoredInterview, a: StoredApplication): Interview {
  const { slug, title, company } = a.job;
  return {
    id: i.id,
    applicationId: i.applicationId,
    job: { slug, title, company: { ...company } },
    scheduledAt: i.scheduledAt,
    mode: i.mode,
    linkOrPlace: i.linkOrPlace,
    status: i.status,
  };
}

function threadView(t: StoredThread, apps: StoredApplication[]): ThreadSummary {
  const a = t.applicationId ? apps.find((x) => x.id === t.applicationId) : undefined;
  return {
    id: t.id,
    with: t.with,
    job: a ? { slug: a.job.slug, title: a.job.title } : null,
    applicationId: t.applicationId,
    lastMessage: t.lastMessage,
    lastAt: t.lastAt,
    unread: t.unread,
  };
}

const LIVE_INTERVIEW = new Set(["proposed", "accepted"]);

/** Interviews still to come on the user's applications, soonest first. */
function upcoming(ctx: MockContext, mine: StoredApplication[]): Interview[] {
  const now = ctx.now().getTime();
  const out: Interview[] = [];
  for (const i of interviewsInStore(getStore())) {
    const a = mine.find((x) => x.id === i.applicationId);
    if (a && LIVE_INTERVIEW.has(i.status) && Date.parse(i.scheduledAt) >= now) out.push(interviewView(i, a));
  }
  return out.sort((x, y) => Date.parse(x.scheduledAt) - Date.parse(y.scheduledAt));
}

/** Why a job suits the profile, in a few plain words; null when nothing matches. */
function reasonFor(job: JobSummary, p: EngineerProfile): string | null {
  // A different discipline is never a match, however close the place.
  if (p.discipline && job.discipline !== p.discipline) return null;
  const reasons: string[] = [];
  if (p.discipline) reasons.push(`${job.discipline} role`);
  if (p.location && (job.location === p.location || job.remote)) reasons.push(job.remote ? "remote" : `in ${job.location}`);
  if (reasons.length === 0) return null;
  return `Matches your profile: ${reasons.join(", ")}`;
}

export class MockApplicationService implements ApplicationService {
  constructor(protected readonly ctx: MockContext) {}

  async apply(userId: string, slug: string, input: ApplyInput): Promise<Application | FormState> {
    const s = getStore();
    const job = jobsInStore(s).find((j) => j.slug === slug);
    if (!job || (await new MockJobService(this.ctx).status(slug)) !== "live") return refuse(APPLY_MESSAGES.notLive);
    const user = usersInStore(s).get(userId);
    if (!user || user.role !== "engineer") return refuse(APPLY_MESSAGES.notLive);
    if (!user.emailVerified || this.ctx.flags.has("email_unverified")) return refuse(APPLY_MESSAGES.unverified);
    const profile = await new MockProfileService(this.ctx).getOwn(userId);
    if (profile.completeness.percent < MIN_COMPLETENESS_TO_APPLY) return refuse(APPLY_MESSAGES.incomplete);

    let cvName: string | null = null;
    if (input.cvKey !== null) {
      const f = filesInStore(s).get(input.cvKey);
      if (!f || f.ownerId !== userId || f.kind !== "cv") return refuse(APPLY_MESSAGES.cv, "cv");
      cvName = f.name;
    }
    if (typeof input.coverLetter !== "string" || input.coverLetter.length > MAX_COVER_LETTER) return refuse("The cover letter is too long.", "coverLetter");
    const answers: Record<string, string> = {};
    for (const q of job.questions ?? []) {
      const a = input.answers[q.id]?.trim() ?? "";
      if (q.required && !a) return refuse("Answer this question.", `answers.${q.id}`);
      if (a.length > MAX_ANSWER) return refuse("This answer is too long.", `answers.${q.id}`);
      if (a) answers[q.id] = a;
    }

    const at = this.ctx.now().toISOString();
    // The profile as submitted: the public preview, without the owner-only fields.
    const engineer: EngineerProfile & { own?: unknown } = structuredClone(profile);
    delete engineer.own;
    delete engineer.ownedByViewer;
    const stored: StoredApplication = {
      id: `a-${randomBytes(6).toString("hex")}`,
      userId,
      jobId: job.id,
      job: summaryOf(job),
      engineer,
      status: "submitted",
      coverLetter: input.coverLetter,
      cvKey: input.cvKey,
      cvName,
      answers,
      timeline: [{ status: "submitted", at }],
      appliedAt: at,
    };
    // Checked here, after the last await and right before the insert: two submits running at once
    // both get this far, and only the first may store.
    const all = applicationsInStore(s);
    if (all.some((a) => a.userId === userId && a.jobId === job.id)) return refuse(APPLY_MESSAGES.duplicate);
    all.push(stored);
    job.applicantCount += 1;
    return view(this.ctx, stored);
  }

  async myApplications(userId: string, status: ApplicationStatus | null, page: number): Promise<Page<Application>> {
    const mine = this.ctx.flags.has("empty_lists")
      ? []
      : applicationsInStore(getStore())
          .filter((a) => a.userId === userId && (status === null || a.status === status))
          .sort((a, b) => Date.parse(b.appliedAt) - Date.parse(a.appliedAt));
    const pages = Math.max(1, Math.ceil(mine.length / APPLICATIONS_PER_PAGE));
    const at = Math.min(Math.max(1, Math.trunc(page) || 1), pages);
    const items = await Promise.all(mine.slice((at - 1) * APPLICATIONS_PER_PAGE, at * APPLICATIONS_PER_PAGE).map((a) => view(this.ctx, a)));
    return { items, page: at, perPage: APPLICATIONS_PER_PAGE, total: mine.length };
  }

  async forJob(userId: string, slug: string): Promise<Application | null> {
    const a = applicationsInStore(getStore()).find((x) => x.userId === userId && x.job.slug === slug);
    return a ? view(this.ctx, a) : null;
  }

  async get(userId: string, id: string): Promise<ApplicationDetail | null> {
    const all = applicationsInStore(getStore());
    const a = all.find((x) => x.id === id && x.userId === userId);
    if (!a) return null;
    const mine = all.filter((x) => x.userId === userId);
    const interview = upcoming(this.ctx, [a])[0] ?? null;
    const thread = threadsInStore(getStore()).find((t) => t.userId === userId && t.applicationId === a.id);
    return { ...(await view(this.ctx, a)), interview, thread: thread ? threadView(thread, mine) : null };
  }

  async withdraw(userId: string, id: string): Promise<Application | null> {
    const a = applicationsInStore(getStore()).find((x) => x.id === id && x.userId === userId);
    if (!a) return null;
    // Final statuses (rejected, hired, withdrawn) stay as they are: repeating a withdraw is harmless.
    if (canWithdraw(a.status)) {
      a.status = "withdrawn";
      a.timeline.push({ status: "withdrawn", at: this.ctx.now().toISOString() });
    }
    return view(this.ctx, a);
  }

  async dashboard(userId: string): Promise<EngineerDashboard> {
    const profile = await new MockProfileService(this.ctx).getOwn(userId);
    const empty = this.ctx.flags.has("empty_lists");
    const all = applicationsInStore(getStore());
    const mine = empty ? [] : all.filter((a) => a.userId === userId);
    const statusCounts = Object.fromEntries(APPLICATION_STATUSES.map((st) => [st, 0])) as Record<ApplicationStatus, number>;
    for (const a of mine) statusCounts[a.status] += 1;
    const applied = new Set(mine.map((a) => a.jobId));
    const matches: JobMatch[] = [];
    if (!empty) {
      for (const job of liveSummaries(this.ctx, userId)) {
        if (matches.length >= DASHBOARD_MATCHES) break;
        const why = applied.has(job.id) ? null : reasonFor(job, profile);
        if (why) matches.push({ ...job, why });
      }
    }
    const unreadThreads = empty
      ? []
      : threadsInStore(getStore())
          .filter((t) => t.userId === userId && t.unread > 0)
          .sort((x, y) => Date.parse(y.lastAt) - Date.parse(x.lastAt))
          .map((t) => threadView(t, mine));
    return { completeness: profile.completeness, matches, statusCounts, interviews: upcoming(this.ctx, mine), unreadThreads };
  }
}
