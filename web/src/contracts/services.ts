/* eslint-disable @typescript-eslint/no-empty-object-type -- interfaces are intentionally empty until later tasks add methods */
/* Service interfaces. Methods are added by later tasks; each gets a doc comment, a mock, an http
   implementation and a row in endpoints.ts. */
import type {
  AuthResult,
  CurrentUser,
  RegisterEmployerInput,
  RegisterEngineerInput,
  SignupRole,
  TotpResult,
  VerifyEmailResult,
} from "./auth";
import type { Company } from "./companies";
import type { FormState, Page } from "./core";
import type { CityCount, CompanyRef, JobDetail, JobFilters, JobStatus, JobSummary } from "./jobs";
import type { Plan } from "./plans";
import type { EngineerProfile } from "./profiles";
import type { ContactMessage } from "./site";

/** Sign-in and the signed-in user. The session keeps only ids; the user is re-read on every request. */
export interface AuthService {
  /**
   * Check a sign-in. `identifier` is an email address or phone number (trimmed, case-insensitive).
   * Returns `ok` or `needs_2fa` with the user's id, `invalid` for an unknown account or wrong
   * password (never saying which), or `rate_limited` with `retryAfter` seconds after 5 failed
   * attempts for that identifier within 15 minutes (the lockout lasts 60 seconds). A successful
   * sign-in clears the failures. Called by anyone (the login form).
   */
  authenticate(identifier: string, password: string): Promise<AuthResult>;

  /**
   * The user with this id as `CurrentUser` (role, company, permissions, unread counts), or null
   * when there is no such user, the account was closed or suspended, or the backend session
   * `sessionToken` (the sealed session's `sid`) was revoked or has expired; the session then ends.
   * A null token is nobody. Called by the session layer for every request with a session.
   */
  getUser(userId: string, sessionToken: string | null): Promise<CurrentUser | null>;

  /**
   * End the backend session `sessionToken` (sign-out). One that has already ended is not an error.
   * Called by the signed-in user (logout); the cookie is cleared even when this fails.
   */
  logout(sessionToken: string): Promise<void>;

  /**
   * Create an engineer account (email and phone unverified) and email it a verification link
   * (valid 24 hours). Returns the new user's id, or a FormState of field errors. An email address
   * or phone number already in use is reported as an error on `email` or `phone`; the backend also
   * emails that address's owner. The caller must not show that difference to the visitor (no
   * account enumeration). Called by anyone (the sign-up form); does not sign anyone in. On success
   * also returns a challenge for the pending sign-up (valid 60 minutes): the BFF keeps it in the
   * visitor's session and passes it to `resendEmail`, so a bare user id cannot trigger mail.
   */
  registerEngineer(values: RegisterEngineerInput): Promise<{ userId: string; challenge: string } | FormState>;

  /**
   * Create an employer account and its company (unverified; the contact is the owner) and email a
   * verification link. Same results and duplicate rules as `registerEngineer`. Called by anyone.
   */
  registerEmployer(values: RegisterEmployerInput): Promise<{ userId: string; challenge: string } | FormState>;

  /**
   * Check a second factor after `authenticate` answered `needs_2fa`. `code` is a 6-digit TOTP code
   * or a one-time recovery code; `challenge` is the one `authenticate` returned (10 minutes). On
   * success returns the new backend session; a wrong code, a stale challenge, or a user locked after
   * 5 wrong codes in 15 minutes (locked for 15 minutes) gives null, never saying which. Called by
   * the frontend for a visitor whose password was just checked.
   */
  verifyTotp(userId: string, code: string, challenge: string | null): Promise<TotpResult | null>;

  /**
   * Verify the email address a link was sent to. `ok` also for a link already used while it is
   * still in time (mail scanners open links first). `expired` past 24 hours; `invalid` for any
   * unknown token. Called by anyone holding the link.
   */
  verifyEmail(token: string): Promise<VerifyEmailResult>;

  /**
   * Send a fresh verification link to the user's email address (earlier links stay valid). Does
   * nothing when the address is already verified, the user is unknown, or the challenge is wrong or
   * stale. `challenge`: the one registration returned, for the visitor who just signed up; null
   * for a signed-in user (the call then carries their session token).
   */
  resendEmail(userId: string, challenge: string | null): Promise<void>;

  /** Text a 6-digit code (valid 10 minutes) to the user's phone number. Called by the signed-in user. */
  sendPhoneOtp(userId: string): Promise<void>;

  /**
   * Check the code texted by `sendPhoneOtp` and mark the phone verified. False for a wrong or old
   * code and while locked (5 wrong codes in 15 minutes lock for 15 minutes). Called by the signed-in user.
   */
  verifyPhone(userId: string, code: string): Promise<boolean>;

  /**
   * Email a password reset link (valid 1 hour) when `identifier` (email or phone) names an account;
   * otherwise nothing. Same answer and similar timing either way. Called by anyone.
   *
   * Backend duties, so the owner can always get a link however others use this: while an earlier
   * reset link for the account is still valid, re-send or reuse it rather than issuing more; and
   * rate-limit sends per account (the BFF limits per identifier and client address, which an
   * attacker can spread over many addresses). Over that limit still answer 204 and send nothing.
   */
  requestPasswordReset(identifier: string): Promise<void>;

  /**
   * Set a new password with a reset link's token. False for an unknown, used or expired token.
   * On success the token is spent and every session of that user is ended. Called by anyone holding the link.
   */
  resetPassword(token: string, password: string): Promise<boolean>;

  /**
   * Give a new social sign-in account its role (it had none) and record that the terms were
   * accepted. Called for the visitor whose social sign-in just created the account, with the
   * challenge that sign-in issued (valid 30 minutes, single use). False when the challenge is wrong,
   * stale or spent, or the account already has a role; nothing changes then.
   */
  completeSocialSignup(userId: string, role: SignupRole, challenge: string): Promise<boolean>;
}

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

  /** The `n` most recently posted live jobs, newest first (none for n <= 0), `saved` set for `viewerId`. Called by anyone. */
  latest(n: number, viewerId: string | null): Promise<JobSummary[]>;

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

/** Engineer profiles. */
export interface ProfileService {
  /**
   * The profile with this handle as `viewer` may see it, or null when there is no such profile or
   * the viewer may not see it (the page answers 404 either way, so a profile's existence never
   * leaks). `public`: anyone. `employers`: signed-in employers whose company is verified. `hidden`:
   * only its owner. The owner always sees their own profile. Fields the engineer has not chosen to
   * show (email, phone, expected salary, current employer) are absent for every viewer, the owner
   * included, so the page is a true preview. Called by anyone.
   */
  getPublic(handle: string, viewer: CurrentUser | null): Promise<EngineerProfile | null>;
}

/** Employers' public pages and the employer directory. */
export interface EmployerService {
  /**
   * Employers whose name or industry contains every word of `q` (case-insensitive; empty matches
   * all), by name, 12 a page. A page beyond the last is clamped to the last; the returned `page` is
   * the one served. Called by anyone.
   */
  directory(q: string, page: number): Promise<Page<Company>>;

  /** The employer with this slug, or null for an unknown slug. Called by anyone. */
  getPublic(slug: string): Promise<Company | null>;

  /**
   * The employer's live jobs, newest first (none for an unknown slug). `viewerId` only sets each
   * job's `saved` flag (the http backend reads the viewer from the session token). Called by anyone.
   */
  publicJobs(slug: string, viewerId?: string | null): Promise<JobSummary[]>;
}

export interface MessagingService {}
export interface NotificationService {}
export interface UploadService {}

/** Plans for the pricing page. This app never takes money; checkout is the billing service's. */
export interface PlanService {
  /** Every plan: engineer plans first, then employer plans, each cheapest first. Called by anyone. */
  plans(): Promise<Plan[]>;
}

/** Admin work. Task 15 adds the queues. */
export interface AdminService {
  /**
   * Keep a contact form message for the team; reports about a job listing go to moderation. The
   * input is already validated. `clientIp` is the sender's address (or null), sent as
   * X-Forwarded-For so the backend can throttle too. Called by anyone (the contact form).
   */
  submitContact(message: ContactMessage, clientIp: string | null): Promise<void>;
}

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
