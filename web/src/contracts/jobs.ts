import type { ISODate, Money } from "@/contracts/core";

/** A company as shown on a job: name, slug for its public page, logo URL if any, verified flag. */
export type CompanyRef = { name: string; slug: string; logo: string | null; verified: boolean };

/** One job in a list or card. Salary is monthly; either end may be missing. */
export type JobSummary = {
  id: string;
  slug: string;
  title: string;
  company: CompanyRef;
  location: string;
  remote: boolean;
  type: string;
  discipline: string;
  salaryMin: Money | null;
  salaryMax: Money | null;
  postedAt: ISODate;
  expiresAt: ISODate | null;
  saved: boolean;
};

export type JobStatus = "draft" | "pending_review" | "live" | "expired" | "closed" | "rejected";

/**
 * A job's own page. `descriptionHtml` is sanitised by the backend and is the only field a page may
 * render as HTML. `registrationRequired` names the professional body (for example "EBK"), or null.
 * `similar` holds up to 4 live jobs, same discipline first.
 */
export type JobDetail = JobSummary & {
  descriptionHtml: string;
  responsibilities: string[];
  requirements: string[];
  skills: string[];
  registrationRequired: string | null;
  applicantCount: number;
  status: JobStatus;
  similar: JobSummary[];
  /** Extra questions the employer asks applicants (P04), in order; absent or empty when none. */
  questions?: JobQuestion[];
};

/** One extra apply question. `id` keys the answer in `Application.answers`. Plain text. */
export type JobQuestion = { id: string; label: string; required: boolean };

// Option tables, copied from frontend/contracts/models.py. Keys are the values used in URLs.
export const DISCIPLINES = { civil: "Civil", electrical: "Electrical", mechanical: "Mechanical", software: "Software" } as const;
export const LOCATIONS = {
  nairobi: "Nairobi",
  mombasa: "Mombasa",
  kisumu: "Kisumu",
  nakuru: "Nakuru",
  eldoret: "Eldoret",
  thika: "Thika",
  remote: "Remote",
} as const;
export const JOB_TYPES = {
  "full-time": "Full-time",
  "part-time": "Part-time",
  contract: "Contract",
  graduate: "Graduate",
  internship: "Internship",
} as const;
export const POSTED_WITHIN = { 1: "Past 24 hours", 7: "Past week", 30: "Past month" } as const;
export const SORTS = { newest: "Newest first", salary: "Highest salary" } as const;
/** Salary floor choices in the filter, KES per month. */
export const SALARY_STEPS = [50_000, 100_000, 200_000, 300_000] as const;
export const MAX_SALARY = 10_000_000;
export const MAX_QUERY = 100;
export const MAX_PAGE = 100_000;

export type Discipline = keyof typeof DISCIPLINES;
export type Location = keyof typeof LOCATIONS;
export type JobType = keyof typeof JOB_TYPES;
export type PostedWithin = keyof typeof POSTED_WITHIN;
export type JobSort = keyof typeof SORTS;

/** Search, filter, sort and page for the job list. Salaries are KES per month; `page` is 1..100000. */
export type JobFilters = {
  q: string;
  discipline: Discipline | null;
  location: Location | null;
  type: JobType | null;
  remote: boolean;
  salaryMin: number | null;
  salaryMax: number | null;
  postedWithin: PostedWithin | null;
  sort: JobSort;
  page: number;
};

export const DEFAULT_FILTERS: Readonly<JobFilters> = Object.freeze({
  q: "",
  discipline: null,
  location: null,
  type: null,
  remote: false,
  salaryMin: null,
  salaryMax: null,
  postedWithin: null,
  sort: "newest",
  page: 1,
});

/** A location with live jobs and how many: `city` is the label ("Nairobi", "Remote"), `slug` its URL key. */
export type CityCount = { city: string; slug: string; count: number };
