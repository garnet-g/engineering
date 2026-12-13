/* eslint-disable @typescript-eslint/no-empty-object-type -- interfaces are intentionally empty until later tasks add methods */
/* Service interfaces. Methods are added by later tasks; each gets a doc comment, a mock, an http
   implementation and a row in endpoints.ts. */
import type { Page } from "./core";
import type { CityCount, CompanyRef, JobDetail, JobFilters, JobStatus, JobSummary } from "./jobs";

export interface AuthService {}

/**
 * Job search, job pages and saved jobs. "Live" means status `live`: only live jobs appear in search,
 * counts and lists. `viewerId` is the signed-in user's id or null; it only sets each job's `saved` flag.
 */
export interface JobService {
  /**
   * Live jobs matching `filters`, newest first (or highest salary first for sort `salary`), 12 a page.
   * A page beyond the last is clamped to the last page; the returned `page` is the one served.
   * Called by anyone.
   */
  search(filters: JobFilters, viewerId: string | null): Promise<Page<JobSummary>>;

  /**
   * The job with this slug when its status is `live`, `expired` or `closed`, with up to 4 live
   * `similar` jobs (same discipline first). Null for an unknown slug or any other status (draft,
   * pending review, rejected). Pages show expired and closed jobs as gone (410). Called by anyone.
   */
  get(slug: string, viewerId: string | null): Promise<JobDetail | null>;

  /**
   * The job's status, `"removed"` when it was taken down, or null for an unknown slug. Cheap; the
   * middleware calls it on every `/jobs/<slug>` request to answer 410 for gone jobs. Called by anyone.
   */
  status(slug: string): Promise<JobStatus | "removed" | null>;

  /** The `n` most recently posted live jobs, newest first (none for n <= 0). Called by anyone. */
  latest(n: number): Promise<JobSummary[]>;

  /** Every location with live jobs and its live job count, largest first, then by name. Called by anyone. */
  cityCounts(): Promise<CityCount[]>;

  /** Up to `n` employers with live jobs, most live jobs first, then by name. Called by anyone. */
  hiringCompanies(n: number): Promise<CompanyRef[]>;

  /**
   * Save the job for the user, or unsave it if already saved; returns the new state.
   * Refused (returns null) unless the job exists and its status is `live`, the same visibility rule
   * the job detail page uses. Called by signed-in engineers only.
   */
  toggleSaved(userId: string, jobId: string): Promise<{ saved: boolean } | null>;
}

export interface ApplicationService {}
export interface ProfileService {}
export interface EmployerService {}
export interface MessagingService {}
export interface NotificationService {}
export interface UploadService {}
export interface PlanService {}
export interface AdminService {}

export type Services = {
  auth: AuthService;
  jobs: JobService;
  applications: ApplicationService;
  profiles: ProfileService;
  employers: EmployerService;
  messaging: MessagingService;
  notifications: NotificationService;
  uploads: UploadService;
  plans: PlanService;
  admin: AdminService;
};
