import Link from "next/link";
import type { ReactNode } from "react";
import { Icon } from "@/components/ui/Icon";
import type { JobSummary } from "@/contracts/jobs";
import { href } from "@/lib/routes";

/** The back link and heading shared by the apply pages. */
export function JobHeading({ job, title }: { job: JobSummary; title: string }) {
  return (
    <>
      <Link href={href("jobs.detail", { slug: job.slug })} className="my-3 inline-flex min-h-11 items-center gap-1.5 rounded-btn pr-2 text-sm font-semibold hover:underline md:my-4">
        <Icon name="back" />
        Back to the job
      </Link>
      <h1 className="text-[28px] font-extrabold leading-tight md:text-[36px]">{title}</h1>
      <p className="mt-2 text-[15px] text-muted">
        {job.title} · {job.company.name} · {job.location}
      </p>
    </>
  );
}

/** A boxed message on the apply page (a gate, or "already applied"). */
export function Notice({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-labelledby="notice-title" className="mt-6 rounded-card border border-line bg-white p-5 sm:p-6">
      <h2 id="notice-title" className="flex items-center gap-2 text-xl font-bold">
        <Icon name="info" className="text-accent-dark" />
        {title}
      </h2>
      <div className="mt-2 grid gap-3 text-[15px]">{children}</div>
    </section>
  );
}
