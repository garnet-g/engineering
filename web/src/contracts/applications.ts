import type { ISODate } from "./core";
import type { JobSummary } from "./jobs";
import type { Interview, ThreadSummary } from "./messaging";
import type { Completeness, EngineerProfile } from "./profiles";

export type ApplicationStatus = "submitted" | "viewed" | "shortlisted" | "interview" | "rejected" | "hired" | "withdrawn";

export const APPLICATION_STATUSES: readonly ApplicationStatus[] = ["submitted", "viewed", "shortlisted", "interview", "rejected", "hired", "withdrawn"];

/** A note an employer keeps on an application. Never shown to the engineer (their copies have none). */
export type Note = { id: string; author: string; body: string; at: ISODate };

/**
 * A job application. `engineer` is a snapshot of the applicant's profile taken when they applied:
 * the public preview (the same field-by-field filter as `ProfileService.getPublic` for the owner),
 * so email, phone, expected salary and the current employer are present only when the engineer
 * shows them, and owner-only data (`own`) is never in it. Pages render whatever is present. The
 * employer's view of an applicant (base spec 5.4: the full submitted profile) is defined with the
 * applicant pipeline and is not this snapshot yet. `cv` is null when none was sent; `signedUrl` is a short-lived link for the viewer, or null when
 * the viewer may not open it. `answers` maps the job's question ids to the answers given. All text
 * is plain text: pages render it escaped.
 */
export type Application = {
  id: string;
  job: JobSummary;
  engineer: EngineerProfile;
  status: ApplicationStatus;
  coverLetter: string;
  cv: { name: string; signedUrl: string | null } | null;
  answers: Record<string, string>;
  notes: Note[];
  timeline: { status: ApplicationStatus; at: ISODate }[];
  appliedAt: ISODate;
};

/** What the apply form sends, already validated. `cvKey` must be an upload of kind `cv` the applicant owns. */
export type ApplyInput = { cvKey: string | null; coverLetter: string; answers: Record<string, string> };

export const MAX_COVER_LETTER = 5000;
export const MAX_ANSWER = 1000;
/** Profile completeness needed to apply (percent). */
export const MIN_COMPLETENESS_TO_APPLY = 60;
/** Applications per page in "my applications". */
export const APPLICATIONS_PER_PAGE = 10;

export function isApplicationStatus(v: unknown): v is ApplicationStatus {
  return typeof v === "string" && (APPLICATION_STATUSES as readonly string[]).includes(v);
}

/** Statuses an application can no longer leave: it cannot be withdrawn from these. */
export const FINAL_STATUSES: readonly ApplicationStatus[] = ["rejected", "hired", "withdrawn"];

/** True when the engineer may still withdraw an application in `status`. */
export function canWithdraw(status: ApplicationStatus): boolean {
  return !FINAL_STATUSES.includes(status);
}

/**
 * One of the engineer's own applications with what E05 shows beside it: the interview booked on it
 * (the next one, or null) and the conversation with the employer about it (or null).
 */
export type ApplicationDetail = Application & { interview: Interview | null; thread: ThreadSummary | null };

/** A job suggested on the dashboard, with a short plain-language reason it matches the profile. */
export type JobMatch = JobSummary & { why: string };

/**
 * The engineer dashboard (E01): profile completeness, up to 3 new live jobs matching the profile
 * that the engineer has not applied for, the number of their applications in each status (every
 * status present, zero when none), upcoming interviews (soonest first, not declined or cancelled),
 * and conversations with unread messages (newest first).
 */
export type EngineerDashboard = {
  completeness: Completeness;
  matches: JobMatch[];
  statusCounts: Record<ApplicationStatus, number>;
  interviews: Interview[];
  unreadThreads: ThreadSummary[];
};

/** Most jobs the dashboard suggests. */
export const DASHBOARD_MATCHES = 3;
