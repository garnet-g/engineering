import Link from "next/link";
import type { ReactNode } from "react";
import type { JobSummary } from "@/contracts/jobs";
import { Icon } from "@/components/ui/Icon";
import { formatMoneyRange } from "@/lib/format";
import { href } from "@/lib/routes";
import { CompanyTile } from "./CompanyTile";

/**
 * Demo A job card: blueprint tile, verified tag, title (the whole card is the link target),
 * company, place and monthly salary. `saveSlot` sits top-right over the tile; give the save
 * control `aria-labelledby` that includes `job-<id>-title`.
 */
export function JobCard({ job, saveSlot }: { job: JobSummary; saveSlot?: ReactNode }) {
  const salary = formatMoneyRange(job.salaryMin, job.salaryMax);
  return (
    <article className="group relative">
      <div className="relative transition-transform duration-200 group-focus-within:-translate-y-[3px] group-hover:-translate-y-[3px]">
        <CompanyTile name={job.company.name} variant="thumb" />
        {job.company.verified && (
          <span className="absolute left-3 top-3 flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-xs font-semibold text-ink">
            <Icon name="shield" className="!h-3.5 !w-3.5 text-success" />
            Verified
          </span>
        )}
      </div>
      {/* Outside the moving tile: its transform would trap z-10 below the title link's full-card overlay. */}
      {saveSlot && (
        <div className="absolute right-1.5 top-1.5 z-10 transition-transform duration-200 group-focus-within:-translate-y-[3px] group-hover:-translate-y-[3px]">
          {saveSlot}
        </div>
      )}
      <div className="px-0.5 pt-3">
        <h3 className="text-[17px] font-bold leading-tight">
          <Link
            id={`job-${job.id}-title`}
            href={href("jobs.detail", { slug: job.slug })}
            className="after:absolute after:inset-0 after:rounded-card after:content-[''] focus-visible:outline-none focus-visible:after:outline focus-visible:after:outline-[3px] focus-visible:after:outline-offset-2 focus-visible:after:outline-teal"
          >
            {job.title}
          </Link>
        </h3>
        <p className="mt-0.5 text-sm text-muted">{job.company.name}</p>
        <p className="text-sm text-muted">
          {job.location}
          {job.type && ` · ${job.type}`}
        </p>
        {salary ? (
          <p className="mt-1.5 text-[15px] font-semibold">
            {salary} <span className="font-normal text-muted">/ month</span>
          </p>
        ) : (
          <p className="mt-1.5 text-[15px] text-muted">Salary not listed</p>
        )}
      </div>
    </article>
  );
}
