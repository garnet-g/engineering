import type { MetadataRoute } from "next";
import { DEFAULT_FILTERS, DISCIPLINES, LOCATIONS } from "@/contracts/jobs";
import { pageCount } from "@/contracts/core";
import { href, type RouteName } from "@/lib/routes";
import { absoluteUrl } from "@/lib/site-url";
import { getServices } from "@/services";

/** Safety cap on pages fetched per list, so a misbehaving backend cannot make this loop for ever. */
const MAX_PAGES = 200;

const STATIC: RouteName[] = ["home.index", "jobs.list", "employers.directory", "billing.pricing", "site.about", "site.contact", "site.help", "site.terms", "site.privacy"];

/** Every page of a paged list. */
async function all<T>(fetchPage: (n: number) => Promise<{ items: T[]; page: number; perPage: number; total: number }>): Promise<T[]> {
  const first = await fetchPage(1);
  const out = [...first.items];
  const pages = Math.min(pageCount(first), MAX_PAGES);
  for (let n = 2; n <= pages; n++) out.push(...(await fetchPage(n)).items);
  return out;
}

/**
 * Public pages for search engines: static pages, live jobs, employers, discipline and location
 * landing pages. Never private areas, gone jobs or engineer profiles.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const services = await getServices();
  const [jobs, companies] = await Promise.all([
    all((page) => services.jobs.search({ ...DEFAULT_FILTERS, page }, null)),
    all((page) => services.employers.directory("", page)),
  ]);
  const paths = [
    ...STATIC.map((r) => href(r)),
    ...Object.keys(DISCIPLINES).map((discipline) => href("jobs.by_discipline", { discipline })),
    ...Object.keys(LOCATIONS).map((location) => href("jobs.by_location", { location })),
    ...companies.map((c) => href("employers.public", { slug: c.slug })),
  ];
  const entries: MetadataRoute.Sitemap = [...new Set(paths)].map((p) => ({ url: absoluteUrl(p) }));
  const seen = new Set<string>();
  for (const j of jobs) {
    if (seen.has(j.slug)) continue;
    seen.add(j.slug);
    entries.push({ url: absoluteUrl(href("jobs.detail", { slug: j.slug })), lastModified: j.postedAt });
  }
  return entries;
}
