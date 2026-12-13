import type { Metadata } from "next";
import { parseJobFilters, type SearchParams } from "@/features/jobs/filters";
import { JobListView } from "@/features/jobs/JobListView";
import { currentViewer, listMetadata, searchJobs } from "@/features/jobs/list";

type Props = { searchParams: Promise<SearchParams> };

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const filters = parseJobFilters(await searchParams);
  return listMetadata(filters, await searchJobs(filters));
}

/** P02 job list: search, filters, sort and page all come from the URL. */
export default async function JobsPage({ searchParams }: Props) {
  const filters = parseJobFilters(await searchParams);
  const page = await searchJobs(filters);
  return <JobListView filters={filters} page={page} viewer={await currentViewer()} />;
}
