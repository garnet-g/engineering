import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { isGone, loadJob, loadJobStatus } from "@/features/jobs/detail";
import { JobGone } from "@/features/jobs/JobGone";
import { currentViewer } from "@/features/jobs/list";
import { href } from "@/lib/routes";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const job = await loadJob(slug);
  return {
    title: job ? `${job.title} at ${job.company.name} (closed)` : "Role no longer available",
    description: job
      ? `This ${job.title} role at ${job.company.name} is closed. See similar ${job.discipline.toLowerCase()} engineering roles.`
      : "This role is no longer available. See other engineering jobs in Kenya.",
    robots: { index: false, follow: true },
  };
}

/**
 * P05 gone page. The middleware rewrites /jobs/<slug> here with status 410 for expired, closed and
 * removed jobs. Visited directly: a live job redirects to its page; unknown or hidden jobs are 404.
 */
export default async function GonePage({ params }: Props) {
  const { slug } = await params;
  const [job, status] = await Promise.all([loadJob(slug), loadJobStatus(slug)]);
  if (status === "live") redirect(href("jobs.detail", { slug }));
  if (!isGone(status)) notFound();
  return <JobGone job={job && isGone(job.status) ? job : null} viewer={await currentViewer()} />;
}
