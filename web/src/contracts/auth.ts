export type Role = "engineer" | "employer" | "admin" | "partner";
export type CompanyRole = "owner" | "recruiter" | "viewer";
export type AdminPermission = "verify" | "moderate" | "users" | "content" | "audit";

export type CurrentUser = {
  id: string;
  name: string;
  initials: string;
  avatarUrl: string | null;
  role: Role;
  emailVerified: boolean;
  phoneVerified: boolean;
  company: { id: string; name: string; verified: boolean; plan: string; capabilities: string[] } | null;
  companyRole: CompanyRole | null;
  plan: "free" | "premium";
  permissions: AdminPermission[];
  unreadNotifications: number;
  unreadMessages: number;
};

/**
 * Outcome of a sign-in attempt. `invalid` is deliberately generic (unknown account and wrong
 * password look the same). `userId` is set for `ok` and `needs_2fa`; `retryAfter` (whole seconds)
 * for `rate_limited`. `sessionToken` (for `ok`) is the backend session the sealed cookie carries as
 * `sid`. `challenge` (for `needs_2fa`) is a short-lived token that only `verifyTotp` accepts, so a
 * second factor is always tied to a password check that just succeeded.
 */
export type AuthResult = {
  status: "ok" | "needs_2fa" | "invalid" | "rate_limited";
  userId?: string;
  retryAfter?: number;
  sessionToken?: string;
  challenge?: string;
};

/** The two roles anyone can sign up for. Admin and partner accounts are made by staff. */
export type SignupRole = "engineer" | "employer";

/** A finished second-factor check: the backend session to sign in with. */
export type TotpResult = { sessionToken: string };

/** What a verify-email link gave: verified, a link past its time, or no such link. */
export type VerifyEmailResult = "ok" | "expired" | "invalid";

/** Engineer sign-up (A04), already validated. `phone` is digits with an optional leading "+". */
export type RegisterEngineerInput = {
  name: string;
  email: string;
  phone: string;
  discipline: string;
  password: string;
  /** Terms of use and privacy policy accepted (always true: the form refuses otherwise). */
  acceptedTerms: true;
};

/** Employer sign-up (A05), already validated. The contact becomes the company's owner. */
export type RegisterEmployerInput = {
  contactName: string;
  email: string;
  phone: string;
  companyName: string;
  registrationNumber: string;
  password: string;
  acceptedTerms: true;
};
