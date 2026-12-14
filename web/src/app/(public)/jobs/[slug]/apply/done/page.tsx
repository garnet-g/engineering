import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { JobHeading } from "@/features/apply/JobHeading";
import { loadJob } from "@/features/jobs/detail";
import { requireRole } from "@/lib/auth/guards";
import { formatDate } from "@/lib/format";
import { href } from "@/lib/routes";
import { getServices } from "@/services";

type Props = { params: Promise<{ slug: string }> };

export const metadata: Metadata = { title: "Application sent", robots: { index: false, follow: false } };

/**
 * P04 confirmation. Only the applicant's own application for this job is shown; without one the
 * visitor goes to the apply page. Everything they wrote is shown as plain (escaped) text.
 */
export default async function ApplyDonePage({ params }: Props) {
  const user = await requireRole("engineer");
  const { slug } = await params;
  const services = await getServices();
  const app = typeof slug === "string" && slug.length <= 200 ? await services.applications.forJob(user.id, slug) : null;
  if (!app) redirect(href("jobs.apply", { slug }));
  const job = await loadJob(slug);
  const labels = new Map((job?.questions ?? []).map((q) => [q.id, q.label]));
  const answers = Object.entries(app.answers);

  return (
    <div className="mx-auto w-full max-w-[760px] px-4 pb-16 sm:px-6">
      <JobHeading job={app.job} title="Application sent" />
      <section aria-labelledby="sent-title" className="mt-6 rounded-card border border-line bg-white p-5 sm:p-6">
        <h2 id="sent-title" className="flex items-center gap-2 text-xl font-bold">
          <Icon name="check" className="text-success" />
          {app.job.company.name} has your application
        </h2>
        <p className="mt-2 text-[15px]">
          Sent <time dateTime={app.appliedAt}>{formatDate(app.appliedAt, "long")}</time>. We will tell you when they look at it. Replies come to your messages.
        </p>
        <dl className="mt-5 grid gap-4 text-[15px]">
          <div>
            <dt className="text-sm font-semibold text-muted">CV</dt>
            <dd>
              {app.cv ? (
                app.cv.signedUrl ? (
                  <a href={app.cv.signedUrl} className="font-semibold underline underline-offset-2" rel="noopener">
                    {app.cv.name}
                  </a>
                ) : (
                  app.cv.name
                )
              ) : (
                "No CV sent"
              )}
            </dd>
          </div>
          <div>
            <dt className="text-sm font-semibold text-muted">Cover letter</dt>
            <dd className="whitespace-pre-line break-words">{app.coverLetter || "None"}</dd>
          </div>
          {answers.map(([id, answer]) => (
            <div key={id}>
              <dt className="text-sm font-semibold text-muted">{labels.get(id) ?? "Your answer"}</dt>
              <dd className="whitespace-pre-line break-words">{answer}</dd>
            </div>
          ))}
        </dl>
      </section>
      <div className="mt-6 flex flex-wrap gap-3">
        <Button href={href("jobs.my_applications")}>See your applications</Button>
        <Button href={href("jobs.list")} variant="secondary">
          Find more jobs
        </Button>
      </div>
    </div>
  );
}
