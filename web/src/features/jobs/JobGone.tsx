import { CompanyTile } from "@/components/cards/CompanyTile";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import type { JobDetail } from "@/contracts/jobs";
import { formatDate } from "@/lib/format";
import { href } from "@/lib/routes";
import { now } from "@/services";
import { JobGrid } from "./JobListView";
import type { Viewer } from "./viewer";

/**
 * A job that no longer takes applications (P05 gone, served with 410 by the middleware): what it
 * was, when it closed, and similar live roles. `job` is null when it was taken down: no details then.
 */
export function JobGone({ job, viewer = "anon" }: { job: JobDetail | null; viewer?: Viewer }) {
  const discipline = job?.discipline.toLowerCase();
  return (
    <div className="mx-auto w-full max-w-[1240px] px-4 pb-16 sm:px-6">
      <div className="mx-auto mt-8 max-w-[640px] rounded-card border border-line bg-white p-6 text-center sm:mt-12 sm:p-8">
        {job && <CompanyTile name={job.company.name} className="mx-auto" />}
        <p className="mt-4">
          <Badge>Closed</Badge>
        </p>
        <h1 className="mt-3 text-[28px] font-extrabold leading-tight sm:text-3xl">
          {job ? "This role is closed" : "This role is no longer available"}
        </h1>
        {job ? (
          <p className="mt-3 text-muted">
            <b className="font-semibold text-ink">{job.title}</b> at {job.company.name} in {job.location} is no longer taking
            applications
            {/* A job closed early keeps a future expiry date: only a past one is a closing date. */}
            {job.expiresAt && Date.parse(job.expiresAt) <= now().getTime() ? `. It closed on ${formatDate(job.expiresAt)}` : ""}.
          </p>
        ) : (
          <p className="mt-3 text-muted">It may have been filled or taken down. There are plenty of other open roles.</p>
        )}
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          {job && discipline && (
            <Button href={href("jobs.by_discipline", { discipline })}>{`See ${discipline} roles`}</Button>
          )}
          <Button href={href("jobs.list")} variant={job ? "secondary" : "primary"}>
            All jobs
          </Button>
        </div>
      </div>

      {job && job.similar.length > 0 && (
        <section aria-labelledby="similar-title" className="pt-14">
          <h2 id="similar-title" className="mb-[22px] text-2xl font-bold md:text-[30px]">
            Similar roles
          </h2>
          <JobGrid jobs={job.similar} viewer={viewer} />
        </section>
      )}
    </div>
  );
}
