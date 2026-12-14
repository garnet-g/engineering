import type { ISODate } from "./core";
import type { JobSummary } from "./jobs";
import type { EngineerProfile } from "./profiles";

export type ApplicationStatus = "submitted" | "viewed" | "shortlisted" | "interview" | "rejected" | "hired" | "withdrawn";

export const APPLICATION_STATUSES: readonly ApplicationStatus[] = ["submitted", "viewed", "shortlisted", "interview", "rejected", "hired", "withdrawn"];

/** A note an employer keeps on an application. Never shown to the engineer (their copies have none). */
export type Note = { id: string; author: string; body: string; at: ISODate };

/**
 * A job application. `engineer` is the profile as submitted (the employer always sees all of it).
 * `cv` is null when none was sent; `signedUrl` is a short-lived link for the viewer, or null when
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
