import type { Metadata } from "next";
import Link from "next/link";
import { AppShell, engineerNav } from "@/components/layout/AppShell";
import { buttonClasses } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { Pagination } from "@/components/ui/Pagination";
import { StatusPill, statusLabel } from "@/components/ui/StatusPill";
import { Tabs } from "@/components/ui/Tabs";
import { APPLICATION_STATUSES, canWithdraw, isApplicationStatus } from "@/contracts/applications";
import { MAX_PAGE } from "@/contracts/jobs";
import { formatDate } from "@/lib/format";
import { requireRole } from "@/lib/auth/guards";
import { href } from "@/lib/routes";
import { getServices } from "@/services";

export const metadata: Metadata = { title: "Your applications", robots: { index: false, follow: false } };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/** A page number from the query: 1..MAX_PAGE, anything else 1. */
function pageOf(v: string | undefined): number {
  if (!v || !/^\d{1,6}$/.test(v)) return 1;
  return Math.min(MAX_PAGE, Math.max(1, Number(v)));
}

/** E04 my applications: a status filter (link tabs), the list newest first, and withdraw for applications still open. */
export default async function MyApplicationsPage({ searchParams }: Props) {
  const user = await requireRole("engineer");
  const sp = await searchParams;
  const raw = one(sp.status);
  const status = isApplicationStatus(raw) ? raw : null;
  const list = await (await getServices()).applications.myApplications(user.id, status, pageOf(one(sp.page)));
  const query = (page: number) => ({ ...(status ? { status } : {}), ...(page > 1 ? { page: String(page) } : {}) });

  const tabs = [
    { key: "all", label: "All", href: href("jobs.my_applications") },
    ...APPLICATION_STATUSES.map((s) => ({ key: s, label: statusLabel(s), href: href("jobs.my_applications", {}, { status: s }) })),
  ];

  return (
    <AppShell user={user} nav={engineerNav(user)} title="Your applications">
      <Tabs items={tabs} current={status ?? "all"} label="Filter by status" />
      <h2 className="sr-only">{status ? `${statusLabel(status)} applications` : "All applications"}</h2>
      <p className="mt-4 text-sm text-muted" aria-live="polite">
        {list.total === 1 ? "1 application" : `${list.total} applications`}
      </p>
      {list.items.length ? (
        <ul className="mt-3 grid gap-3">
          {list.items.map((a) => {
            const titleId = `application-${a.id}-title`;
            return (
              <li key={a.id} className="flex flex-col gap-3 rounded-card border border-line bg-white p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
                <div className="min-w-0">
                  <h3 className="text-[17px] font-bold leading-tight">
                    <Link id={titleId} href={href("jobs.my_application", { id: a.id })} className="underline-offset-2 hover:underline">
                      {a.job.title}
                    </Link>
                  </h3>
                  <p className="text-sm text-muted">
                    {a.job.company.name} · {a.job.location}
                  </p>
                  <p className="mt-1.5 flex flex-wrap items-center gap-2 text-sm text-muted">
                    <StatusPill status={a.status} />
                    <span>
                      Applied <time dateTime={a.appliedAt}>{formatDate(a.appliedAt)}</time>
                    </span>
                  </p>
                </div>
                <div className="flex shrink-0 flex-wrap gap-2">
                  <Link href={href("jobs.my_application", { id: a.id })} aria-describedby={titleId} className={buttonClasses("secondary", "sm")}>
                    View
                  </Link>
                  {canWithdraw(a.status) && (
                    <Link href={href("jobs.my_application", { id: a.id }, { confirm: "withdraw" })} aria-describedby={titleId} className={buttonClasses("ghost", "sm")}>
                      Withdraw
                    </Link>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      ) : status ? (
        <div className="mt-3">
          <EmptyState
            level={2}
            icon="file"
            title={`No ${statusLabel(status).toLowerCase()} applications`}
            text="Try another status, or see all your applications."
            action={{ label: "Show all applications", href: href("jobs.my_applications") }}
          />
        </div>
      ) : (
        <div className="mt-3">
          <EmptyState level={2} icon="file" title="No applications yet" text="When you apply for a job it shows here, with where it has got to." action={{ label: "Find a job", href: href("jobs.list"), variant: "primary" }} />
        </div>
      )}
      <Pagination page={list} hrefFor={(n) => href("jobs.my_applications", {}, query(n))} />
    </AppShell>
  );
}
