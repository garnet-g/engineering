import type { Metadata } from "next";
import Link from "next/link";
import { JobCard } from "@/components/cards/JobCard";
import { AppShell, engineerNav } from "@/components/layout/AppShell";
import { buttonClasses } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { statusLabel } from "@/components/ui/StatusPill";
import { APPLICATION_STATUSES, type ApplicationStatus } from "@/contracts/applications";
import { Card, InterviewSummary, ThreadLine } from "@/features/engineer/parts";
import { SaveButton } from "@/features/jobs/SaveButton";
import { CompletenessMeter } from "@/features/profile/CompletenessMeter";
import { requireRole } from "@/lib/auth/guards";
import { href } from "@/lib/routes";
import { getServices, now } from "@/services";

export const metadata: Metadata = { title: "Dashboard", robots: { index: false, follow: false } };

/** Stages always shown on the dashboard; the final ones only when there are some. */
const ALWAYS: readonly ApplicationStatus[] = ["submitted", "viewed", "shortlisted", "interview"];

/** E01 engineer dashboard: profile strength, new matching jobs, applications by status, interviews and unread messages. */
export default async function EngineerDashboardPage() {
  const user = await requireRole("engineer");
  const d = await (await getServices()).applications.dashboard(user.id);
  const total = APPLICATION_STATUSES.reduce((n, s) => n + d.statusCounts[s], 0);
  const shown = APPLICATION_STATUSES.filter((s) => ALWAYS.includes(s) || d.statusCounts[s] > 0);
  const firstMissing = d.completeness.missing[0];
  const today = now();

  return (
    <AppShell user={user} nav={engineerNav(user)} title="Dashboard">
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
        <div className="grid min-w-0 gap-5">
          <Card id="matches-title" title="New jobs for you" link={d.matches.length ? { label: "See all jobs", href: href("jobs.list") } : undefined}>
            {d.matches.length ? (
              <ul className="grid gap-x-4 gap-y-6 sm:grid-cols-2 xl:grid-cols-3">
                {d.matches.map((job) => (
                  <li key={job.id}>
                    <JobCard job={job} saveSlot={<SaveButton job={job} viewer="engineer" />} />
                    <p className="mt-1 px-0.5 text-sm text-teal">{job.why}</p>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState
                icon="search"
                title="No new matches yet"
                text="We suggest jobs from your discipline and location. Finish your profile or browse every open job."
                action={{ label: "Browse jobs", href: href("jobs.list") }}
              />
            )}
          </Card>

          <Card id="applications-title" title="Your applications" link={total ? { label: "See all", href: href("jobs.my_applications") } : undefined}>
            {total ? (
              <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {shown.map((s) => (
                  <li key={s}>
                    <Link
                      href={href("jobs.my_applications", {}, { status: s })}
                      className="flex min-h-11 flex-col rounded-2xl bg-sand px-4 py-3 hover:bg-line"
                    >
                      <span className="font-heading text-2xl font-extrabold">{d.statusCounts[s]}</span>
                      <span className="text-sm">{statusLabel(s)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState icon="file" title="No applications yet" text="Jobs you apply for show here, with where each one has got to." action={{ label: "Find a job", href: href("jobs.list") }} />
            )}
          </Card>
        </div>

        <div className="grid min-w-0 gap-5">
          <div className="grid gap-3">
            <CompletenessMeter completeness={d.completeness} compact />
            {firstMissing ? (
              <Link href={href("profiles.edit_step", { step: firstMissing.step })} className={buttonClasses("primary", "md", "w-full")}>
                Finish your profile
              </Link>
            ) : (
              <Link href={href("profiles.overview")} className={buttonClasses("secondary", "md", "w-full")}>
                View your profile
              </Link>
            )}
          </div>

          <Card id="interviews-title" title="Upcoming interviews">
            {d.interviews.length ? (
              <ul className="grid gap-4">
                {d.interviews.map((i) => (
                  <li key={i.id}>
                    <InterviewSummary interview={i} />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-[15px] text-muted">No interviews booked. Employers will invite you here and by email.</p>
            )}
          </Card>

          <Card id="messages-title" title="Unread messages" link={{ label: "All messages", href: href("messaging.inbox") }}>
            {d.unreadThreads.length ? (
              <ul className="grid gap-1">
                {d.unreadThreads.map((t) => (
                  <li key={t.id}>
                    <ThreadLine thread={t} now={today} />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-[15px] text-muted">You are all caught up.</p>
            )}
          </Card>
        </div>
      </div>
    </AppShell>
  );
}
