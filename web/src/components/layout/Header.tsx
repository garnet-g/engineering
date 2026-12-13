import Link from "next/link";
import type { CurrentUser } from "@/contracts/auth";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { href } from "@/lib/routes";
import { AccountMenu } from "./AccountMenu";
import { Logo } from "./Logo";

const NAV_LINK = "inline-flex min-h-11 items-center rounded-full px-3.5 hover:bg-sand";

/**
 * Public header (Demo A). Phones (< 720px): logo mark and the compact search; the bottom tab bar
 * carries navigation. From md (720px) the main nav and account control show, so tablets keep
 * navigation; the compact search returns at lg (1024px) where there is room for both.
 */
export function Header({ user }: { user: CurrentUser | null }) {
  return (
    <header className="sticky top-0 z-20 border-b border-line bg-bg/90 backdrop-blur-[10px]">
      <div className="mx-auto flex h-16 w-full max-w-[1240px] items-center gap-2.5 px-4 sm:px-6 md:gap-4 lg:h-[76px] lg:gap-5">
        <Logo nameClassName="hidden md:inline" />
        <Link
          href={href("jobs.list")}
          className="mx-auto flex min-h-12 min-w-0 max-w-[420px] flex-1 items-center gap-2.5 overflow-hidden whitespace-nowrap rounded-full border border-line bg-white py-1.5 pl-[18px] pr-1.5 text-sm text-muted shadow-card transition-colors hover:border-muted md:hidden lg:flex"
        >
          <span className="truncate">
            <b className="font-semibold text-ink">Search jobs</b> · Any discipline · Anywhere
          </span>
          <span className="ml-auto grid h-9 w-9 shrink-0 place-items-center rounded-full bg-accent-dark text-white">
            <Icon name="search" className="!h-4 !w-4" />
          </span>
        </Link>
        <nav aria-label="Main" className="hidden items-center gap-1 text-sm font-medium md:ml-auto md:flex lg:ml-0">
          <Link href={href("jobs.list")} className={NAV_LINK}>
            Browse jobs
          </Link>
          <Link href={href("billing.pricing")} className={NAV_LINK}>
            For employers
          </Link>
          <Button href={href("jobs.post_new")} variant="secondary" size="sm" className="ml-1">
            Post a job
          </Button>
        </nav>
        <div className="hidden items-center md:flex">
          {user ? (
            <AccountMenu name={user.name} role={user.role} avatarUrl={user.avatarUrl} />
          ) : (
            <Link href={href("auth.login")} className={`${NAV_LINK} text-sm font-medium`}>
              Log in
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
