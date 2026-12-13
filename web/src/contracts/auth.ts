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
