import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { AppShell, engineerNav } from "@/components/layout/AppShell";
import { buttonClasses } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { StatusPill, statusLabel } from "@/components/ui/StatusPill";
import { canWithdraw } from "@/contracts/applications";
import { withdrawAction } from "@/features/engineer/actions";
import { Card, Flash, InterviewSummary, ThreadLine } from "@/features/engineer/parts";
import { formatDate, formatMoneyRange } from "@/lib/format";
import { requireRole } from "@/lib/auth/guards";
import { href } from "@/lib/routes";
import { getServices, now } from "@/services";

export const metadata: Metadata = { title: "Your application", robots: { index: false, follow: false } };

type Props = { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

const ID = /^[A-Za-z0-9_-]{1,64}$/;

const DONE: Record<string, string> = {
  withdrawn: "Your application is withdrawn. The employer can see that you withdrew.",
};

/**
 * E05 one application: where it has got to (timeline), the job, the interview slot, the
 * conversation with the employer, what was sent, and withdraw with a confirmation step that is a
 * page state (`?confirm=withdraw`), so it works without JavaScript. Someone else's application: 404.
 */
export default async function MyApplicationPage({ params, searchParams }: Props) {
  const user = await requireRole("engineer");
  const { id } = await params;
  if (!ID.test(id)) notFound();
  const services = await getServices();
  const app = await services.applications.get(user.id, id);
  if (!app) notFound();
  const sp = await searchParams;
  const done = typeof sp.done === "string" ? sp.done : undefined;
  const open = canWithdraw(app.status);
  const confirming = open && sp.confirm === "withdraw";
  // Question labels come from the job; a job no longer shown leaves the answers unlabelled.
  const job = Object.keys(app.answers).length ? await services.jobs.get(app.job.slug, user.id) : null;
  const label = (qid: string, n: number) => job?.questions?.find((q) => q.id === qid)?.label ?? `Question ${n + 1}`;
  const salary = formatMoneyRange(app.job.salaryMin, app.job.salaryMax);

  return (
    <AppShell user={user} nav={engineerNav(user)} title={app.job.title}>
      <Link href={href("jobs.my_applications")} className="-mt-3 mb-4 inline-flex min-h-11 items-center gap-1 text-sm font-semibold underline-offset-2 hover:underline">
        <Icon name="back" />
        All applications
      </Link>
      {done && DONE[done] && <Flash text={DONE[done]} />}
      {done === "final" && (
        <p role="status" className="mb-5 rounded-2xl bg-warning-soft px-4 py-3 text-[15px] text-warning">
          This application is {statusLabel(app.status).toLowerCase()} and can no longer be withdrawn.
        </p>
      )}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
        <div className="grid min-w-0 gap-5">
          <section aria-labelledby="job-title" className="rounded-card border border-line bg-white p-4 sm:p-5">
            <h2 id="job-title" className="sr-only">
              The job
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              <StatusPill status={app.status} />
              <span className="text-sm text-muted">
                Applied <time dateTime={app.appliedAt}>{formatDate(app.appliedAt)}</time>
              </span>
            </div>
            <p className="mt-2 font-semibold">{app.job.company.name}</p>
            <p className="text-sm text-muted">
              {app.job.location} · {app.job.type}
              {salary && ` · ${salary} a month`}
            </p>
            <Link href={href("jobs.detail", { slug: app.job.slug })} className="mt-2 inline-flex min-h-11 items-center text-sm font-semibold underline underline-offset-2">
              View the job advert
            </Link>
          </section>

          <Card id="timeline-title" title="Progress">
            <ol className="relative grid gap-4 border-l-2 border-line pl-5">
              {app.timeline.map((t, i) => (
                <li key={`${t.status}-${i}`} className="relative">
                  <span
                    aria-hidden="true"
                    className={`absolute -left-[27px] top-1 h-3 w-3 rounded-full ring-4 ring-white ${i === app.timeline.length - 1 ? "bg-accent-dark" : "bg-muted"}`}
                  />
                  <p className="font-semibold">{statusLabel(t.status)}</p>
                  <p className="text-sm text-muted">
                    <time dateTime={t.at}>{formatDate(t.at)}</time>
                  </p>
                </li>
              ))}
            </ol>
          </Card>

          <Card id="sent-title" title="What you sent">
            <dl className="grid gap-4 text-[15px]">
              <div>
                <dt className="text-sm font-semibold">CV</dt>
                <dd>
                  {app.cv ? (
                    app.cv.signedUrl ? (
                      <a href={app.cv.signedUrl} className="inline-flex min-h-11 items-center gap-1.5 underline underline-offset-2">
                        <Icon name="file" />
                        {app.cv.name}
                      </a>
                    ) : (
                      app.cv.name
                    )
                  ) : (
                    <span className="text-muted">No CV sent</span>
                  )}
                </dd>
              </div>
              <div>
                <dt className="text-sm font-semibold">Cover letter</dt>
                <dd className="whitespace-pre-line break-words">{app.coverLetter || <span className="text-muted">No cover letter</span>}</dd>
              </div>
              {Object.entries(app.answers).map(([qid, answer], n) => (
                <div key={qid}>
                  <dt className="text-sm font-semibold">{label(qid, n)}</dt>
                  <dd className="whitespace-pre-line break-words">{answer}</dd>
                </div>
              ))}
            </dl>
          </Card>
        </div>

        <div className="grid min-w-0 gap-5">
          <Card id="interview-title" title="Interview">
            {app.interview ? (
              <InterviewSummary interview={app.interview} linkToApplication={false} />
            ) : (
              <p className="text-[15px] text-muted">No interview booked. If the employer invites you, the time and place show here.</p>
            )}
          </Card>

          <Card id="messages-title" title="Messages">
            {app.thread ? (
              <ThreadLine thread={app.thread} now={now()} />
            ) : (
              <p className="text-[15px] text-muted">No messages yet. If the employer writes to you about this job, the conversation shows here.</p>
            )}
          </Card>

          {open && (
            <section aria-labelledby="withdraw-title" className="rounded-card border border-line bg-white p-4 sm:p-5">
              <h2 id="withdraw-title" className="text-lg font-bold">
                Withdraw
              </h2>
              {confirming ? (
                <div className="mt-2">
                  <p id="withdraw-confirm" className="text-[15px]">
                    Withdraw your application for {app.job.title} at {app.job.company.name}? The employer will see that you withdrew, and you cannot apply for this job again.
                  </p>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <form action={withdrawAction.bind(null, app.id)}>
                      <SubmitButton variant="danger" pendingLabel="Withdrawing…">
                        Yes, withdraw
                      </SubmitButton>
                    </form>
                    <Link href={href("jobs.my_application", { id: app.id })} className={buttonClasses("secondary")}>
                      Keep my application
                    </Link>
                  </div>
                </div>
              ) : (
                <>
                  <p className="mt-1 text-[15px] text-muted">No longer interested? Withdrawing tells the employer and cannot be undone.</p>
                  <Link href={href("jobs.my_application", { id: app.id }, { confirm: "withdraw" })} className={buttonClasses("secondary", "md", "mt-3 w-full")}>
                    Withdraw application
                  </Link>
                </>
              )}
            </section>
          )}
        </div>
      </div>
    </AppShell>
  );
}
