import "server-only";
import type { AlertFrequency } from "@/contracts/alerts";
import type { ApplicationStatus } from "@/contracts/applications";
import type { InterviewMode, InterviewStatus } from "@/contracts/messaging";

/* The demo engineer's activity for the engineer area (E01, E04 to E07): applications in each
   stage, one interview, two unread conversations and two alerts. Dates are days before the store
   is seeded, so the area always looks current. Jobs and employers are the fictional fixtures; the
   jobs used by the apply flow tests (j-101, j-109) are left free to apply for. */

export const DEMO_ENGINEER = "u-eng-wanjiru";
/** Another engineer (Amina Otieno, not a demo account): her application must stay invisible to others. */
export const OTHER_ENGINEER = "u-eng-amina";

export type SeedApplication = {
  id: string;
  userId: string;
  jobId: string;
  /** Profile handle of the applicant (snapshot taken at seeding). */
  handle: string;
  coverLetter: string;
  /** Status changes, oldest first, as [status, days ago]; the first is `submitted`. */
  steps: [ApplicationStatus, number][];
};

export const SEED_APPLICATIONS: readonly SeedApplication[] = [
  {
    id: "a-seed-geotech",
    userId: DEMO_ENGINEER,
    jobId: "j-108",
    handle: "wanjiru-kamau",
    coverLetter: "I have designed pad and raft foundations for mid-rise frames and would like to grow into geotechnical work.\nI can start after one month's notice.",
    steps: [["submitted", 13], ["viewed", 11], ["shortlisted", 8], ["interview", 3]],
  },
  {
    id: "a-seed-qs",
    userId: DEMO_ENGINEER,
    jobId: "j-107",
    handle: "wanjiru-kamau",
    coverLetter: "I prepare quantities for my own designs and know the school and clinic projects you build.",
    steps: [["submitted", 10], ["viewed", 8], ["shortlisted", 5]],
  },
  {
    id: "a-seed-treatment",
    userId: DEMO_ENGINEER,
    jobId: "j-103",
    handle: "wanjiru-kamau",
    coverLetter: "Structural work on two water tanks gave me a taste for treatment works.",
    steps: [["submitted", 6], ["viewed", 4]],
  },
  {
    id: "a-seed-roads",
    userId: DEMO_ENGINEER,
    jobId: "j-102",
    handle: "wanjiru-kamau",
    coverLetter: "I spent three years on road and drainage works in Mombasa as a graduate engineer.",
    steps: [["submitted", 2]],
  },
  {
    id: "a-seed-network",
    userId: DEMO_ENGINEER,
    jobId: "j-106",
    handle: "wanjiru-kamau",
    coverLetter: "",
    steps: [["submitted", 8], ["viewed", 7], ["rejected", 4]],
  },
  {
    id: "a-seed-amina",
    userId: OTHER_ENGINEER,
    jobId: "j-104",
    handle: "amina-otieno",
    coverLetter: "Private to Amina.",
    steps: [["submitted", 1]],
  },
];

/** The interview on the demo engineer's shortlisted geotechnical application, in two days at 10:00 Nairobi time. */
export const SEED_INTERVIEWS: readonly {
  id: string;
  applicationId: string;
  inDays: number;
  /** UTC hour (07:00 UTC is 10:00 in Nairobi). */
  utcHour: number;
  mode: InterviewMode;
  linkOrPlace: string | null;
  status: InterviewStatus;
}[] = [
  { id: "i-seed-geotech", applicationId: "a-seed-geotech", inDays: 2, utcHour: 7, mode: "in_person", linkOrPlace: "Kilele Construction office, Mombasa Road, Nairobi", status: "accepted" },
];

/** Conversations the demo engineer has not read yet (two, matching the account's unread count). */
export const SEED_THREADS: readonly { id: string; userId: string; applicationId: string; with: string; lastMessage: string; hoursAgo: number; unread: number }[] = [
  {
    id: "t-seed-geotech",
    userId: DEMO_ENGINEER,
    applicationId: "a-seed-geotech",
    with: "Kilele Construction",
    lastMessage: "We look forward to meeting you. Please bring your registration certificate.",
    hoursAgo: 5,
    unread: 1,
  },
  {
    id: "t-seed-qs",
    userId: DEMO_ENGINEER,
    applicationId: "a-seed-qs",
    with: "Mara Structures",
    lastMessage: "Could you share two references from your recent projects?",
    hoursAgo: 26,
    unread: 1,
  },
];

/** The demo engineer's alerts, as query strings (parsed with parseJobFilters when seeded). */
export const SEED_ALERTS: readonly { id: string; userId: string; query: string; frequency: AlertFrequency; active: boolean; daysAgo: number }[] = [
  { id: "al-seed-civil-nairobi", userId: DEMO_ENGINEER, query: "discipline=civil&location=nairobi", frequency: "daily", active: true, daysAgo: 20 },
  { id: "al-seed-structural", userId: DEMO_ENGINEER, query: "q=structural&salary_min=200000", frequency: "weekly", active: false, daysAgo: 45 },
  { id: "al-seed-amina", userId: OTHER_ENGINEER, query: "discipline=software&remote=1", frequency: "daily", active: true, daysAgo: 3 },
];
