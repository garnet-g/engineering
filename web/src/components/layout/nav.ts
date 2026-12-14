import type { AdminPermission, CurrentUser } from "@/contracts/auth";
import type { IconName } from "@/components/ui/Icon";
import { href } from "@/lib/routes";

export type NavItem = {
  label: string;
  href: string;
  icon: IconName;
  /** Unread count shown as a badge. */
  count?: number;
  /** Active only on exactly this path (dashboards). Default: this path and anything below it. */
  exact?: boolean;
  /** Path prefix that marks the item active, when it differs from href (settings tabs). */
  match?: string;
  /** Shown in the phone tab bar when the list is too long for it; the rest go under "More". */
  tab?: boolean;
};

export function engineerNav(user: CurrentUser): NavItem[] {
  return [
    { label: "Home", href: href("engineer.dashboard"), icon: "home", exact: true, tab: true },
    { label: "Jobs", href: href("jobs.list"), icon: "search", tab: true },
    { label: "Saved", href: href("jobs.saved"), icon: "heart" },
    { label: "Applications", href: href("jobs.my_applications"), icon: "file", tab: true },
    { label: "Profile", href: href("profiles.overview"), icon: "user" },
    { label: "Messages", href: href("messaging.inbox"), icon: "msg", count: user.unreadMessages, tab: true },
    { label: "Alerts", href: href("jobs.alerts"), icon: "bell" },
    { label: "Settings", href: href("profiles.settings", { tab: "account" }), icon: "settings", match: "/me/settings" },
  ];
}

/** Team management is for company owners only. */
export function employerNav(user: CurrentUser): NavItem[] {
  const items: NavItem[] = [
    { label: "Dashboard", href: href("employers.dashboard"), icon: "grid", exact: true, tab: true },
    { label: "Jobs", href: href("employers.jobs"), icon: "brief", tab: true },
    { label: "Candidates", href: href("employers.candidates"), icon: "users", tab: true },
    { label: "Messages", href: href("messaging.employer_inbox"), icon: "msg", count: user.unreadMessages, tab: true },
  ];
  if (user.companyRole === "owner") items.push({ label: "Team", href: href("employers.team"), icon: "user" });
  items.push(
    { label: "Company", href: href("employers.company_edit"), icon: "building" },
    { label: "Settings", href: href("employers.settings", { tab: "account" }), icon: "settings", match: "/employer/settings" },
  );
  return items;
}

const ADMIN_SECTIONS: { perm: AdminPermission; item: NavItem }[] = [
  { perm: "verify", item: { label: "Verification", href: href("admin.verification_queue"), icon: "shield" } },
  { perm: "moderate", item: { label: "Moderation", href: href("admin.moderation_queue"), icon: "flag" } },
  { perm: "users", item: { label: "Users", href: href("admin.users"), icon: "users" } },
  { perm: "content", item: { label: "Content", href: href("admin.content"), icon: "file" } },
  { perm: "audit", item: { label: "Audit log", href: href("admin.audit_log"), icon: "list" } },
];

/** Fails closed: no user, a non-admin or an admin without permissions gets no entries at all. */
export function adminNav(user: CurrentUser | null): NavItem[] {
  if (!user || user.role !== "admin" || user.permissions.length === 0) return [];
  const allowed = ADMIN_SECTIONS.filter((s) => user.permissions.includes(s.perm)).map((s) => s.item);
  return [{ label: "Dashboard", href: href("admin.dashboard"), icon: "grid", exact: true }, ...allowed];
}

export function navFor(user: CurrentUser): NavItem[] {
  if (user.role === "employer") return employerNav(user);
  if (user.role === "admin") return adminNav(user);
  return engineerNav(user);
}

/** Phone tab bar on public pages. */
export function publicTabs(user: CurrentUser | null): NavItem[] {
  const explore: NavItem = { label: "Explore", href: href("home.index"), icon: "search", exact: true };
  if (!user) {
    // Base spec tabs (Explore, Saved, Messages, Profile); signed out, Profile is the login page.
    return [
      explore,
      { label: "Saved", href: href("jobs.saved"), icon: "heart" },
      { label: "Messages", href: href("messaging.inbox"), icon: "msg" },
      { label: "Log in", href: href("auth.login"), icon: "user" },
    ];
  }
  if (user.role === "employer") {
    return [
      explore,
      { label: "Jobs", href: href("employers.jobs"), icon: "brief" },
      { label: "Messages", href: href("messaging.employer_inbox"), icon: "msg", count: user.unreadMessages },
      { label: "Dashboard", href: href("employers.dashboard"), icon: "grid", exact: true },
    ];
  }
  if (user.role === "admin") {
    return [explore, { label: "Jobs", href: href("jobs.list"), icon: "brief" }, { label: "Admin", href: href("admin.dashboard"), icon: "grid" }];
  }
  return [
    explore,
    { label: "Saved", href: href("jobs.saved"), icon: "heart" },
    { label: "Messages", href: href("messaging.inbox"), icon: "msg", count: user.unreadMessages },
    { label: "Profile", href: href("profiles.overview"), icon: "user" },
  ];
}

/** Badge text for an unread count. */
export function countText(n: number): string {
  return n < 100 ? String(n) : "99+";
}

/** True when `item` is the current page. */
export function isActive(item: Pick<NavItem, "href" | "exact" | "match">, pathname: string | null): boolean {
  if (!pathname) return false;
  if (pathname === item.href) return true;
  if (item.exact) return false;
  const prefix = item.match ?? item.href;
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}
