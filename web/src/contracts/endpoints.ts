import type { Role } from "./auth";
import type { Services } from "./services";

/** One REST row per service method. The http services and docs/api-endpoints.md are built from this. */
export type Endpoint = {
  service: keyof Services;
  method: string;
  http: "GET" | "POST" | "PUT" | "DELETE";
  path: string;
  auth: "none" | "user" | Role;
  request?: string;
  response: string;
};

export const ENDPOINTS: Endpoint[] = [
  // auth
  { service: "auth", method: "authenticate", http: "POST", path: "/auth/login", auth: "none", request: "{ identifier, password }", response: "AuthResult" },
  { service: "auth", method: "getUser", http: "GET", path: "/auth/users/{id}", auth: "user", response: "CurrentUser (404 when unknown, closed or suspended)" },
  { service: "auth", method: "logout", http: "POST", path: "/auth/logout", auth: "user", response: "204 (401 when the session already ended: ignored)" },
  // Tokens and codes travel in JSON bodies, never in a URL path or query, so they stay out of access logs.
  { service: "auth", method: "registerEngineer", http: "POST", path: "/auth/register/engineer", auth: "none", request: "RegisterEngineerInput", response: "{ userId, challenge } (422 { errors: { field: [message] } }; email or phone in use: 409 { field })" },
  { service: "auth", method: "registerEmployer", http: "POST", path: "/auth/register/employer", auth: "none", request: "RegisterEmployerInput", response: "{ userId, challenge } (422 / 409 as registerEngineer)" },
  { service: "auth", method: "verifyTotp", http: "POST", path: "/auth/2fa", auth: "none", request: "{ userId, code, challenge }", response: "TotpResult (401 for a wrong code, stale challenge or lockout)" },
  { service: "auth", method: "verifyEmail", http: "POST", path: "/auth/verify-email", auth: "none", request: "{ token }", response: '{ result: "ok" | "expired" | "invalid" }' },
  { service: "auth", method: "resendEmail", http: "POST", path: "/auth/verify-email/resend", auth: "none", request: "{ userId, challenge } from registration; or { userId } with the signed-in user's token", response: "204 (also when the challenge is wrong or stale: nothing is sent)" },
  { service: "auth", method: "sendPhoneOtp", http: "POST", path: "/auth/phone/send", auth: "user", request: "{ userId }", response: "204" },
  { service: "auth", method: "verifyPhone", http: "POST", path: "/auth/phone/verify", auth: "user", request: "{ userId, code }", response: "{ verified: boolean }" },
  { service: "auth", method: "requestPasswordReset", http: "POST", path: "/auth/password-reset", auth: "none", request: "{ identifier }", response: "204 (always, account or not; the backend re-sends or reuses an outstanding valid reset token and rate-limits sends per account, still answering 204)" },
  { service: "auth", method: "resetPassword", http: "POST", path: "/auth/password-reset/confirm", auth: "none", request: "{ token, password }", response: "{ ok: boolean }" },
  { service: "auth", method: "completeSocialSignup", http: "POST", path: "/auth/social/complete", auth: "none", request: "{ userId, role, challenge }", response: "204 (401 for a wrong, stale or spent challenge)" },
  // jobs: query params use the URL names of JobFilters (q, discipline, location, type, remote,
  // salary_min, salary_max, posted_within, sort, page); defaults are left out.
  { service: "jobs", method: "search", http: "GET", path: "/jobs", auth: "none", request: "JobFilters (query)", response: "Page<JobSummary>" },
  { service: "jobs", method: "get", http: "GET", path: "/jobs/{slug}", auth: "none", response: "JobDetail (404 when not live, expired or closed)" },
  { service: "jobs", method: "status", http: "GET", path: "/jobs/{slug}/status", auth: "none", response: '{ status: JobStatus | "removed" } (404 when unknown)' },
  { service: "jobs", method: "latest", http: "GET", path: "/job-feed/latest", auth: "none", request: "n (query)", response: "JobSummary[]" },
  { service: "jobs", method: "cityCounts", http: "GET", path: "/job-feed/city-counts", auth: "none", response: "CityCount[]" },
  { service: "jobs", method: "hiringCompanies", http: "GET", path: "/hiring-companies", auth: "none", request: "n (query)", response: "CompanyRef[]" },
  { service: "jobs", method: "toggleSaved", http: "POST", path: "/me/saved-jobs/{jobId}/toggle", auth: "engineer", response: "{ saved: boolean } (404 unless the job is live)" },
  { service: "jobs", method: "saved", http: "GET", path: "/me/saved-jobs", auth: "engineer", request: "page (query)", response: "Page<JobSummary & { status: JobStatus }> (live, expired or closed; most recently saved first)" },
  { service: "jobs", method: "unsave", http: "DELETE", path: "/me/saved-jobs/{jobId}", auth: "engineer", response: "{ removed: boolean } (any job status; false when it was not saved)" },
  { service: "jobs", method: "alerts", http: "GET", path: "/me/alerts", auth: "engineer", response: "Alert[] (newest first)" },
  { service: "jobs", method: "createAlert", http: "POST", path: "/me/alerts", auth: "engineer", request: "{ filters: JobFilters, frequency: \"daily\" | \"weekly\" }", response: "Alert (409 { message } at 20 alerts or for the same filters; 422 { errors })" },
  { service: "jobs", method: "toggleAlert", http: "POST", path: "/me/alerts/{id}/toggle", auth: "engineer", response: "Alert (404 when not the caller's)" },
  { service: "jobs", method: "deleteAlert", http: "DELETE", path: "/me/alerts/{id}", auth: "engineer", response: "204 (404 when not the caller's)" },
  // profiles: the backend filters by the session token's user (anonymous without one).
  { service: "profiles", method: "getPublic", http: "GET", path: "/engineers/{handle}", auth: "none", response: "EngineerProfile, already filtered for the viewer (404 when unknown or not visible to the viewer)" },
  { service: "profiles", method: "getOwn", http: "GET", path: "/me/profile", auth: "engineer", response: "OwnProfile (an empty profile is made for a new engineer)" },
  { service: "profiles", method: "saveStep", http: "PUT", path: "/me/profile/steps/{step}", auth: "engineer", request: "StepValues[step]", response: "OwnProfile (404 for an unknown step; 422 { errors: { field: [message] } })" },
  { service: "profiles", method: "setVisibility", http: "PUT", path: "/me/profile/visibility", auth: "engineer", request: "{ visibility }", response: "OwnProfile" },
  { service: "profiles", method: "completeness", http: "GET", path: "/me/profile/completeness", auth: "engineer", response: "Completeness (the BFF reads it from EngineerProfile.completeness and does not call this)" },
  // uploads: PUT the bytes to the returned url with `fields` as headers; storage checks size and the first bytes.
  { service: "uploads", method: "sign", http: "POST", path: "/uploads", auth: "user", request: "{ kind, filename, size, contentType }", response: "{ url, fields, key } (422 { error })" },
  { service: "uploads", method: "get", http: "GET", path: "/uploads/{key}", auth: "user", response: "UploadInfo (404 unless the caller uploaded it and it is complete)" },
  { service: "uploads", method: "signedUrl", http: "GET", path: "/uploads/{key}/signed-url", auth: "user", response: "{ url } valid 10 minutes (404 when the caller may not see the file)" },
  // applications
  { service: "applications", method: "apply", http: "POST", path: "/jobs/{slug}/applications", auth: "engineer", request: "ApplyInput", response: "Application (409 { message } when already applied; 422 { errors, formErrors } for gates and fields)" },
  { service: "applications", method: "myApplications", http: "GET", path: "/me/applications", auth: "engineer", request: "status, page (query)", response: "Page<Application> (no employer notes)" },
  { service: "applications", method: "forJob", http: "GET", path: "/me/applied-jobs/{slug}", auth: "engineer", response: "Application (404 when the caller has not applied)" },
  { service: "applications", method: "get", http: "GET", path: "/me/applications/{id}", auth: "engineer", response: "ApplicationDetail (404 when unknown or not the caller's; no employer notes)" },
  { service: "applications", method: "withdraw", http: "POST", path: "/me/applications/{id}/withdraw", auth: "engineer", response: "Application (unchanged when already withdrawn, rejected or hired; 404 when not the caller's)" },
  { service: "applications", method: "dashboard", http: "GET", path: "/me/dashboard", auth: "engineer", response: "EngineerDashboard" },
  // employers
  { service: "employers", method: "directory", http: "GET", path: "/companies", auth: "none", request: "q, page (query)", response: "Page<Company>" },
  { service: "employers", method: "getPublic", http: "GET", path: "/companies/{slug}", auth: "none", response: "Company (404 when unknown)" },
  { service: "employers", method: "publicJobs", http: "GET", path: "/companies/{slug}/jobs", auth: "none", response: "JobSummary[] (live only; empty when unknown)" },
  // plans
  { service: "plans", method: "plans", http: "GET", path: "/plans", auth: "none", response: "Plan[]" },
  // admin
  { service: "admin", method: "submitContact", http: "POST", path: "/contact", auth: "none", request: "ContactMessage (X-Forwarded-For: the sender's address)", response: "204 (429 when the backend throttles)" },
];
