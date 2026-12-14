import type { ISODate } from "./core";
import type { CompanyRef } from "./jobs";

/*
 * Messaging and interviews. Task 9 declares the summaries the engineer dashboard and the
 * application page show; the messaging task adds threads, messages and the service methods.
 */

export type InterviewMode = "video" | "phone" | "in_person";
export type InterviewStatus = "proposed" | "accepted" | "declined" | "cancelled" | "done";

export const INTERVIEW_MODES: Readonly<Record<InterviewMode, string>> = { video: "Video call", phone: "Phone call", in_person: "In person" };

/**
 * An interview slot on an application. `linkOrPlace` is a meeting link (http(s) only; pages show it
 * as text unless it is http(s)) or a place, or null when not decided. Plain text.
 */
export type Interview = {
  id: string;
  applicationId: string;
  job: { slug: string; title: string; company: CompanyRef };
  scheduledAt: ISODate;
  mode: InterviewMode;
  linkOrPlace: string | null;
  status: InterviewStatus;
};

/**
 * A conversation as a list shows it: who it is with (a company name for an engineer), the job it is
 * about, the last message (plain text, cut by the backend to about 160 characters), and how many
 * messages the viewer has not read.
 */
export type ThreadSummary = {
  id: string;
  with: string;
  job: { slug: string; title: string } | null;
  applicationId: string | null;
  lastMessage: string;
  lastAt: ISODate;
  unread: number;
};
