import Link from "next/link";
import { JobCard } from "@/components/cards/JobCard";
import { EmptyState } from "@/components/ui/EmptyState";
import { Pagination } from "@/components/ui/Pagination";
import { pageCount, type Page } from "@/contracts/core";
import type { JobFilters, JobSummary } from "@/contracts/jobs";
import { href } from "@/lib/routes";
import { filtersToQuery, isFiltered, listHeading, RESULTS_ID, RESULTS_TITLE_ID } from "./filters";
import { JobFiltersBar } from "./JobFiltersBar";
import { ResultsAnnouncer } from "./ResultsAnnouncer";
import { SaveButton } from "./SaveButton";
import type { Viewer } from "./viewer";
import { pageHref, type Landing } from "./list";

export const JOB_GRID = "grid grid-cols-1 gap-x-[22px] gap-y-[26px] sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4";

/** A grid of job cards with save hearts (none for signed-in non-engineers). */
export function JobGrid({ jobs, viewer }: { jobs: JobSummary[]; viewer: Viewer }) {
  return (
    <ul role="list" className={JOB_GRID}>
      {jobs.map((job) => (
        <li key={job.id}>
          <JobCard job={job} saveSlot={viewer === "other" ? undefined : <SaveButton job={job} viewer={viewer} />} />
        </li>
      ))}
    </ul>
  );
}

type Props = {
  filters: JobFilters;
  page: Page<JobSummary>;
  landing?: Landing;
  /** A line under the heading on landing pages. */
  intro?: string;
  viewer?: Viewer;
};

/** The job list: filter bar, heading with live count, results grid, pagination or an empty state. */
export function JobListView({ filters, page, landing, intro, viewer = "anon" }: Props) {
  const pages = pageCount(page);
  return (
    <div className="mx-auto w-full max-w-[1240px] px-4 pb-16 sm:px-6">
      <JobFiltersBar filters={filters} />

      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 pb-5 pt-7">
        <h1 id={RESULTS_TITLE_ID} tabIndex={-1} className="text-[26px] font-bold leading-tight md:text-[30px]">
          {listHeading(filters)}
        </h1>
        <ResultsAnnouncer total={page.total} page={page.page} pages={pages} />
      </div>
      {intro && <p className="-mt-2 mb-6 max-w-[60ch] text-muted">{intro}</p>}

      <div id={RESULTS_ID} aria-busy="false" className="transition-opacity duration-150 aria-busy:opacity-60">
        {page.items.length > 0 ? (
          <>
            <JobGrid jobs={page.items} viewer={viewer} />
            <Pagination page={page} hrefFor={(n) => pageHref(filters, n, landing)} />
          </>
        ) : isFiltered(filters) ? (
          <div className="mt-2">
            <EmptyState
              level={2}
              icon="search"
              title="No jobs match"
              text={`${filters.q ? `Nothing matches “${filters.q}”. ` : ""}Try fewer words or clear the filters to see every open job.`}
              action={{ label: "Clear filters", href: href("jobs.list") }}
            />
            <p className="mt-4 text-center text-sm text-muted">
              Or{" "}
              <Link
                className="font-semibold text-ink underline underline-offset-4"
                href={href("jobs.alerts", {}, { from: new URLSearchParams(filtersToQuery(filters, { page: null, sort: null })).toString() })}
              >
                create an alert
              </Link>{" "}
              and we will email you when a job like this is posted.
            </p>
          </div>
        ) : (
          <EmptyState
            level={2}
            title="No open jobs right now"
            text="Check back soon, or create an alert to hear about new jobs first."
            action={{ label: "Create an alert", href: href("jobs.alerts") }}
          />
        )}
      </div>
    </div>
  );
}
