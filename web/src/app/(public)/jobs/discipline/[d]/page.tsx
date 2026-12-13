import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DISCIPLINES, type Discipline } from "@/contracts/jobs";
import { parseJobFilters, type SearchParams } from "@/features/jobs/filters";
import { JobListView } from "@/features/jobs/JobListView";
import { currentViewer, listMetadata, searchJobs, type Landing } from "@/features/jobs/list";

type Props = { params: Promise<{ d: string }>; searchParams: Promise<SearchParams> };

const INTROS: Record<Discipline, string> = {
  civil: "Structural, roads, water, geotechnical and site roles with consultants and contractors.",
  electrical: "Power systems, solar, protection, commissioning and design roles.",
  mechanical: "Maintenance, HVAC, marine, rail and plant roles.",
  software: "Backend, embedded, data and GIS roles, many of them remote.",
};

async function load({ params, searchParams }: Props) {
  const { d } = await params;
  if (!Object.hasOwn(DISCIPLINES, d)) notFound();
  const discipline = d as Discipline;
  const filters = { ...parseJobFilters(await searchParams), discipline };
  const landing: Landing = { kind: "discipline", slug: discipline };
  return { discipline, filters, landing, page: await searchJobs(filters) };
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { filters, page, landing } = await load(props);
  return listMetadata(filters, page, landing);
}

/** P03 discipline landing page, e.g. /jobs/discipline/civil. */
export default async function DisciplinePage(props: Props) {
  const { discipline, filters, page, landing } = await load(props);
  return <JobListView filters={filters} page={page} landing={landing} intro={INTROS[discipline]} viewer={await currentViewer()} />;
}
