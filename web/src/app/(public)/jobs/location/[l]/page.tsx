import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LOCATIONS, type Location } from "@/contracts/jobs";
import { parseJobFilters, type SearchParams } from "@/features/jobs/filters";
import { JobListView } from "@/features/jobs/JobListView";
import { currentViewer, listMetadata, searchJobs, type Landing } from "@/features/jobs/list";

type Props = { params: Promise<{ l: string }>; searchParams: Promise<SearchParams> };

async function load({ params, searchParams }: Props) {
  const { l } = await params;
  if (!Object.hasOwn(LOCATIONS, l)) notFound();
  const location = l as Location;
  const filters = { ...parseJobFilters(await searchParams), location };
  const landing: Landing = { kind: "location", slug: location };
  return { location, filters, landing, page: await searchJobs(filters) };
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { filters, page, landing } = await load(props);
  return listMetadata(filters, page, landing);
}

/** P03 location landing page, e.g. /jobs/location/mombasa or /jobs/location/remote. */
export default async function LocationPage(props: Props) {
  const { location, filters, page, landing } = await load(props);
  const intro =
    location === "remote"
      ? "Roles you can do from anywhere, with employers in Kenya."
      : `Open roles with employers in and around ${LOCATIONS[location]}.`;
  return <JobListView filters={filters} page={page} landing={landing} intro={intro} viewer={await currentViewer()} />;
}
