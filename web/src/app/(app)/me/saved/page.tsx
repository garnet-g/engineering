import type { Metadata } from "next";
import { JobCard } from "@/components/cards/JobCard";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { AppShell, engineerNav } from "@/components/layout/AppShell";
import { Badge } from "@/components/ui/Badge";
import { EmptyState } from "@/components/ui/EmptyState";
import { Pagination } from "@/components/ui/Pagination";
import { MAX_PAGE } from "@/contracts/jobs";
import { unsaveAction } from "@/features/engineer/actions";
import { Flash } from "@/features/engineer/parts";
import { requireRole } from "@/lib/auth/guards";
import { href } from "@/lib/routes";
import { getServices } from "@/services";

export const metadata: Metadata = { title: "Saved jobs", robots: { index: false, follow: false } };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

function pageOf(v: string | string[] | undefined): number {
  const s = Array.isArray(v) ? v[0] : v;
  if (!s || !/^\d{1,6}$/.test(s)) return 1;
  return Math.min(MAX_PAGE, Math.max(1, Number(s)));
}

const ENDED: Record<string, string> = { expired: "Expired", closed: "Closed" };

/** E06 saved jobs: a grid of cards, jobs that have ended marked as such, and Remove on each (a plain form). */
export default async function SavedJobsPage({ searchParams }: Props) {
  const user = await requireRole("engineer");
  const sp = await searchParams;
  const list = await (await getServices()).jobs.saved(user.id, pageOf(sp.page));

  return (
    <AppShell user={user} nav={engineerNav(user)} title="Saved jobs">
      {sp.done === "removed" && <Flash text="Removed from your saved jobs." />}
      {list.items.length ? (
        <>
          <p className="mb-4 text-sm text-muted">{list.total === 1 ? "1 saved job" : `${list.total} saved jobs`}</p>
          <ul className="grid gap-x-5 gap-y-8 sm:grid-cols-2 xl:grid-cols-3">
            {list.items.map((job) => {
              const ended = ENDED[job.status];
              return (
                <li key={job.id} className={ended ? "opacity-80" : undefined}>
                  <JobCard
                    job={job}
                    saveSlot={
                      ended ? (
                        <Badge tone="danger" className="m-2 px-3 py-1 text-[13px]">
                          {ended}
                          <span className="sr-only">: this job is no longer taking applications</span>
                        </Badge>
                      ) : undefined
                    }
                  />
                  <form action={unsaveAction.bind(null, job.id)} className="mt-2">
                    <SubmitButton variant="ghost" className="-ml-2 px-2 text-sm" pendingLabel="Removing…">
                      <span aria-hidden="true">Remove</span>
                      <span className="sr-only">{`Remove ${job.title} from saved jobs`}</span>
                    </SubmitButton>
                  </form>
                </li>
              );
            })}
          </ul>
        </>
      ) : (
        <EmptyState
          level={2}
          icon="heart"
          title="No saved jobs"
          text="Tap the heart on any job to keep it here for later."
          action={{ label: "Browse jobs", href: href("jobs.list"), variant: "primary" }}
        />
      )}
      <Pagination page={list} hrefFor={(n) => href("jobs.saved", {}, n > 1 ? { page: String(n) } : undefined)} />
    </AppShell>
  );
}
