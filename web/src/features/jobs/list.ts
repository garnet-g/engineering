import "server-only";
import type { Metadata } from "next";
import { cache } from "react";
import type { Page } from "@/contracts/core";
import type { JobFilters, JobSummary } from "@/contracts/jobs";
import { href } from "@/lib/routes";
import { getServices } from "@/services";
import { getCurrentUser } from "@/lib/auth/current-user";
import { filtersToQuery, listHeading } from "./filters";
import { viewerOf, type Viewer } from "./viewer";

/** A discipline or location landing page: its own path, heading and intro. */
export type Landing = { kind: "discipline" | "location"; slug: string };

/** Who is looking, for the save hearts (read once per request). */
export const currentViewer = cache(async (): Promise<Viewer> => viewerOf(await getCurrentUser()));

/** The signed-in user's id or null, for services that set `saved` (read once per request). */
export const currentViewerId = cache(async (): Promise<string | null> => (await getCurrentUser())?.id ?? null);

/** One search per request even though metadata and the page both ask (keyed by the filters). */
const searchByKey = cache(async (key: string): Promise<Page<JobSummary>> => {
  const user = await getCurrentUser();
  return (await getServices()).jobs.search(JSON.parse(key) as JobFilters, user?.id ?? null);
});

export function searchJobs(f: JobFilters): Promise<Page<JobSummary>> {
  return searchByKey(JSON.stringify(f));
}

/** Link to page `n` of these results, on the landing page's own path when there is one. */
export function pageHref(f: JobFilters, n: number, landing?: Landing): string {
  if (landing?.kind === "discipline") {
    return href("jobs.by_discipline", { discipline: landing.slug }, filtersToQuery(f, { discipline: null, page: n }));
  }
  if (landing?.kind === "location") {
    return href("jobs.by_location", { location: landing.slug }, filtersToQuery(f, { location: null, page: n }));
  }
  return href("jobs.list", {}, filtersToQuery(f, { page: n }));
}

/** Only discipline, location, sort and page set: results worth indexing. */
function indexable(f: JobFilters): boolean {
  return !f.q && !f.type && !f.remote && f.salaryMin === null && f.salaryMax === null && f.postedWithin === null;
}

/** The URL search engines should index for these results, or null (noindex). Sort is ignored. */
export function canonicalFor(f: JobFilters, page: number, landing?: Landing): string | null {
  if (!indexable(f)) return null;
  const base = { ...f, sort: "newest" as const };
  if (landing) return pageHref(base, page, landing);
  if (f.discipline && !f.location) return pageHref(base, page, { kind: "discipline", slug: f.discipline });
  if (f.location && !f.discipline) return pageHref(base, page, { kind: "location", slug: f.location });
  return pageHref(base, page);
}

export function listTitle(f: JobFilters, page: number): string {
  return `${listHeading(f)}${f.q ? ` matching “${f.q}”` : ""}${page > 1 ? `, page ${page}` : ""}`;
}

export function listMetadata(f: JobFilters, page: Page<JobSummary>, landing?: Landing): Metadata {
  const title = listTitle(f, page.page);
  const n = page.total;
  const description = `${listHeading(f)}: ${n} open job${n === 1 ? "" : "s"} from employers in Kenya. Filter by discipline, location, job type and salary.`;
  const canonical = canonicalFor(f, page.page, landing);
  return {
    title,
    description,
    ...(canonical ? { alternates: { canonical } } : { robots: { index: false, follow: true } }),
    openGraph: { title, description, type: "website", ...(canonical ? { url: canonical } : {}) },
  };
}
