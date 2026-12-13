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
 * for `rate_limited`.
 */
export type AuthResult = {
  status: "ok" | "needs_2fa" | "invalid" | "rate_limited";
  userId?: string;
  retryAfter?: number;
};
