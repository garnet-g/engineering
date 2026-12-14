import "server-only";
import { randomBytes } from "node:crypto";
import {
  APPLICATIONS_PER_PAGE,
  MAX_ANSWER,
  MAX_COVER_LETTER,
  MIN_COMPLETENESS_TO_APPLY,
  type Application,
  type ApplicationStatus,
  type ApplyInput,
} from "@/contracts/applications";
import type { FormState, Page } from "@/contracts/core";
import type { JobSummary } from "@/contracts/jobs";
import type { EngineerProfile } from "@/contracts/profiles";
import type { ApplicationService } from "@/contracts/services";
import type { MockContext } from "../index";
import { getStore, registerSeed, type Store } from "../store";
import { usersInStore } from "./auth";
import { jobsInStore, MockJobService } from "./jobs";
import { MockProfileService } from "./profiles";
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

registerSeed("applications", (s) => {
  s.data["applications"] = [] as StoredApplication[];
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

export class MockApplicationService implements ApplicationService {
  constructor(protected readonly ctx: MockContext) {}

  async apply(userId: string, slug: string, input: ApplyInput): Promise<Application | FormState> {
    const s = getStore();
    const job = jobsInStore(s).find((j) => j.slug === slug);
    if (!job || (await new MockJobService(this.ctx).status(slug)) !== "live") return refuse(APPLY_MESSAGES.notLive);
    const user = usersInStore(s).get(userId);
    if (!user || user.role !== "engineer") return refuse(APPLY_MESSAGES.notLive);
    if (!user.emailVerified || this.ctx.flags.has("email_unverified")) return refuse(APPLY_MESSAGES.unverified);
    const all = applicationsInStore(s);
    if (all.some((a) => a.userId === userId && a.jobId === job.id)) return refuse(APPLY_MESSAGES.duplicate);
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
}
