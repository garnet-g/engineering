import "server-only";
import type { CurrentUser } from "@/contracts/auth";
import { isMockMode } from "@/lib/mode";

/**
 * Demo accounts for the mock host, ported from frontend/app/services/mock/fixtures/users.py (same
 * ids, names and emails) plus an employer recruiter. They exist only in mock mode. Every account
 * signs in with the demo password; /dev lists them and switches between them without one.
 */

/** Dev-only shared password for every demo account. Never accepted outside mock mode: use demoPassword(). */
export const DEMO_PASSWORD = "engineers-demo";

/** The demo password when mock services are in use, else null (nobody can sign in with it). */
export function demoPassword(): string | null {
  return isMockMode() ? DEMO_PASSWORD : null;
}

/** Mock only: the code every authenticator app and every text message "shows". Listed on /dev. */
export const DEMO_CODE = "246810";
/** Mock only: a recovery code that works for every 2FA account. Listed on /dev. */
export const DEMO_RECOVERY_CODE = "ECDEMO-2468";
/** Seeded email links (mock): one that verifies the demo engineer, one past its time. */
export const DEMO_VERIFY_TOKEN = "demo-verify-link-0001-aaaaaaaaaaaaaaaa";
export const EXPIRED_VERIFY_TOKEN = "demo-expired-verify-link-0001-bbbbbbbb";
/** Seeded reset link past its time (mock). */
export const EXPIRED_RESET_TOKEN = "demo-expired-reset-link-0001-cccccccccc";

export type AccountKey = "engineer" | "employer_owner" | "employer_recruiter" | "employer_viewer" | "admin";

export type DemoAccount = {
  key: AccountKey;
  label: string;
  email: string;
  phone: string;
  twofa: boolean;
  user: CurrentUser;
};

const MARA = {
  id: "c-mara",
  name: "Mara Structures",
  verified: true,
  plan: "growth",
  capabilities: ["can_feature_jobs", "can_message_candidates"],
};

const base = {
  avatarUrl: null,
  emailVerified: true,
  phoneVerified: true,
  company: null,
  companyRole: null,
  plan: "free",
  permissions: [],
  unreadNotifications: 0,
  unreadMessages: 0,
} satisfies Partial<CurrentUser>;

function account(a: Omit<DemoAccount, "twofa" | "user"> & { twofa?: boolean; user: Omit<CurrentUser, keyof typeof base> & Partial<CurrentUser> }): DemoAccount {
  return { twofa: false, ...a, user: { ...base, ...a.user } };
}

export const DEMO_ACCOUNTS: Readonly<Record<AccountKey, DemoAccount>> = {
  engineer: account({
    key: "engineer",
    label: "Engineer",
    email: "wanjiru.kamau@example.com",
    phone: "+254700000101",
    user: { id: "u-eng-wanjiru", name: "Wanjiru Kamau", initials: "WK", role: "engineer", unreadNotifications: 3, unreadMessages: 2 },
  }),
  employer_owner: account({
    key: "employer_owner",
    label: "Employer owner",
    email: "otieno.ochieng@example.com",
    phone: "+254700000201",
    user: {
      id: "u-emp-otieno",
      name: "Otieno Ochieng",
      initials: "OO",
      role: "employer",
      company: MARA,
      companyRole: "owner",
      unreadNotifications: 5,
      unreadMessages: 4,
    },
  }),
  employer_recruiter: account({
    key: "employer_recruiter",
    label: "Employer recruiter",
    email: "njeri.wambui@example.com",
    phone: "+254700000203",
    user: {
      id: "u-emp-njeri",
      name: "Njeri Wambui",
      initials: "NW",
      role: "employer",
      company: MARA,
      companyRole: "recruiter",
      unreadNotifications: 2,
      unreadMessages: 3,
    },
  }),
  employer_viewer: account({
    key: "employer_viewer",
    label: "Employer viewer",
    email: "achieng.atieno@example.com",
    phone: "+254700000202",
    user: {
      id: "u-emp-achieng",
      name: "Achieng Atieno",
      initials: "AA",
      role: "employer",
      company: MARA,
      companyRole: "viewer",
      unreadNotifications: 1,
    },
  }),
  admin: account({
    key: "admin",
    label: "Admin",
    email: "baraka.mwangi@example.com",
    phone: "+254700000301",
    twofa: true,
    user: {
      id: "u-adm-baraka",
      name: "Baraka Mwangi",
      initials: "BM",
      role: "admin",
      permissions: ["verify", "moderate", "users", "content", "audit"],
    },
  }),
};

export function isAccountKey(v: unknown): v is AccountKey {
  return typeof v === "string" && Object.prototype.hasOwnProperty.call(DEMO_ACCOUNTS, v);
}
