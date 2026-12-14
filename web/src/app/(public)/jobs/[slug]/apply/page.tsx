import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { CsrfMeta, csrfToken } from "@/components/layout/CsrfMeta";
import { Button } from "@/components/ui/Button";
import { MIN_COMPLETENESS_TO_APPLY } from "@/contracts/applications";
import { idleForm } from "@/contracts/core";
import { ApplyForm } from "@/features/apply/ApplyForm";
import { JobHeading, Notice } from "@/features/apply/JobHeading";
import { loadJob } from "@/features/jobs/detail";
import { requireRole } from "@/lib/auth/guards";
import { formatDate } from "@/lib/format";
import { href } from "@/lib/routes";
import { getServices } from "@/services";

type Props = { params: Promise<{ slug: string }> };

export const metadata: Metadata = { title: "Apply", robots: { index: false, follow: false } };

/**
 * P04 apply. Engineers only (the middleware and this guard). Gates, in order: already applied
 * (link to it), email not verified, profile under 60 percent (what is missing, with links). A job
 * that is no longer live goes back to its page (which answers 410).
 */
export default async function ApplyPage({ params }: Props) {
  const user = await requireRole("engineer");
  const { slug } = await params;
  const job = await loadJob(slug);
  if (!job) notFound();
  if (job.status !== "live") redirect(href("jobs.detail", { slug: job.slug }));
  const services = await getServices();
  const [existing, profile] = await Promise.all([services.applications.forJob(user.id, job.slug), services.profiles.getOwn(user.id)]);
  const completeness = services.profiles.completeness(profile);

  let body;
  if (existing) {
    body = (
      <Notice title="You have already applied">
        <p>
          You applied for this job on <time dateTime={existing.appliedAt}>{formatDate(existing.appliedAt, "long")}</time>. The employer will be in touch through your messages.
        </p>
        <p>
          <Button href={href("jobs.apply_done", { slug: job.slug })} variant="secondary">
            See your application
          </Button>
        </p>
      </Notice>
    );
  } else if (!user.emailVerified) {
    body = (
      <Notice title="Verify your email address first">
        <p>We sent a link to your email address when you signed up. Open it, then come back to apply.</p>
        <p>
          <Button href={href("auth.verify_email_pending")}>Send a new link</Button>
        </p>
      </Notice>
    );
  } else if (completeness.percent < MIN_COMPLETENESS_TO_APPLY) {
    body = (
      <Notice title="Finish your profile to apply">
        <p>
          Your profile is {completeness.percent}% complete. Employers need at least {MIN_COMPLETENESS_TO_APPLY}% to judge an application. Still to do:
        </p>
        <ul className="grid gap-0.5" aria-label="Missing from your profile">
          {completeness.missing.map((m) => (
            <li key={m.step}>
              <Link href={href("profiles.edit_step", { step: m.step })} className="inline-flex min-h-11 items-center font-semibold underline underline-offset-2">
                {m.label}
              </Link>
            </li>
          ))}
        </ul>
      </Notice>
    );
  } else {
    body = (
      <div className="mt-6 rounded-card border border-line bg-white p-4 sm:p-6">
        <CsrfMeta token={await csrfToken()} />
        <ApplyForm slug={job.slug} questions={job.questions ?? []} profileCv={profile.own.cv ? { name: profile.own.cv.name } : null} initial={idleForm()} />
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-[760px] px-4 pb-16 sm:px-6">
      <JobHeading job={job} title={`Apply for ${job.title}`} />
      {body}
    </div>
  );
}
