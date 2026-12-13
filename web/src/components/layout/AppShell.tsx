import Link from "next/link";
import type { ReactNode } from "react";
import type { CurrentUser } from "@/contracts/auth";
import { Icon } from "@/components/ui/Icon";
import { cx } from "@/lib/cx";
import { href } from "@/lib/routes";
import { AccountMenu } from "./AccountMenu";
import { BottomTabs } from "./BottomTabs";
import { Logo } from "./Logo";
import { countText, type NavItem } from "./nav";
import { Sidebar } from "./Sidebar";

export type { NavItem } from "./nav";
export { adminNav, employerNav, engineerNav } from "./nav";

type Props = {
  user: CurrentUser;
  nav: NavItem[];
  /** The page's h1. Required and must not be blank. */
  title: string;
  /** Extra controls in the top bar, before the bell. */
  actions?: ReactNode;
  /** Band above the shell (the admin environment strip). */
  strip?: ReactNode;
  /** Denser spacing (admin). */
  dense?: boolean;
  children: ReactNode;
};

/**
 * Engineer and employer area (and, through AdminShell, admin): sidebar from lg (1024px), a top
 * bar with the bell and account menu, the page h1 first inside main (skip-link target), and the
 * tab bar below lg so 720-1023px keeps navigation.
 */
export function AppShell({ user, nav, title, actions, strip, dense = false, children }: Props) {
  if (!title.trim()) throw new Error("AppShell needs a non-empty title for the page h1");
  const unread = user.unreadNotifications;
  return (
    <div className="min-h-screen bg-sand pb-[76px] lg:pb-0">
      {strip}
      <div className="lg:grid lg:grid-cols-[248px_minmax(0,1fr)]">
        <aside className="sticky top-0 hidden h-screen flex-col gap-1 overflow-y-auto border-r border-line bg-bg px-4 py-5 lg:flex">
          <Logo className="mb-5 px-2" />
          <Sidebar items={nav} />
        </aside>
        <div className="min-w-0">
          <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-line bg-sand/90 px-4 backdrop-blur-[10px] sm:px-6">
            <Logo className="lg:hidden" nameClassName="hidden" />
            <div className="ml-auto flex items-center gap-1">
              {actions}
              {user.role === "engineer" && (
                <Link
                  href={href("notifications.center")}
                  aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"}
                  className="relative grid h-11 w-11 place-items-center rounded-full hover:bg-white/70"
                >
                  <Icon name="bell" />
                  {unread > 0 && (
                    <span aria-hidden="true" className="absolute right-0.5 top-1 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-accent-dark px-1 text-[11px] font-bold leading-none text-white">
                      {countText(unread)}
                    </span>
                  )}
                </Link>
              )}
              <AccountMenu name={user.name} role={user.role} avatarUrl={user.avatarUrl} />
            </div>
          </header>
          <main id="main" className={cx("page-fade mx-auto w-full max-w-[1120px] px-4 sm:px-6", dense ? "py-5 lg:py-6" : "py-6 lg:py-8")}>
            {/* Inside main so the skip link lands on the page title. */}
            <h1 className={cx("break-words font-bold", dense ? "mb-4 text-2xl" : "mb-5 text-2xl lg:text-[28px]")}>{title}</h1>
            {children}
          </main>
        </div>
      </div>
      <BottomTabs items={nav} className="lg:hidden" />
    </div>
  );
}
