import "server-only";
import type { MetadataRoute } from "next";
import { pageCount } from "@/contracts/core";
import { DEFAULT_FILTERS, DISCIPLINES, LOCATIONS } from "@/contracts/jobs";
import type { Services } from "@/contracts/services";
import { href, type RouteName } from "@/lib/routes";
import { absoluteUrl } from "@/lib/site-url";
import { getServices } from "@/services";

/** Pages fetched per list at most (12 a page: 1,200 jobs and 1,200 employers), well under the 50,000-URL sitemap limit. */
export const SITEMAP_MAX_PAGES = 100;
/** How long a built sitemap is served before it is rebuilt. It holds public data only, never per-user data. */
export const SITEMAP_TTL_MS = 60 * 60_000;

const STATIC: RouteName[] = ["home.index", "jobs.list", "employers.directory", "billing.pricing", "site.about", "site.contact", "site.help", "site.terms", "site.privacy"];

/** Every page of a paged list, up to SITEMAP_MAX_PAGES, one request at a time (gentle on the backend). */
async function all<T>(fetchPage: (n: number) => Promise<{ items: T[]; page: number; perPage: number; total: number }>): Promise<T[]> {
  const first = await fetchPage(1);
  const out = [...first.items];
  const pages = Math.min(pageCount(first), SITEMAP_MAX_PAGES);
  for (let n = 2; n <= pages; n++) out.push(...(await fetchPage(n)).items);
  return out;
}

async function build(services: Services): Promise<MetadataRoute.Sitemap> {
  const jobs = await all((page) => services.jobs.search({ ...DEFAULT_FILTERS, page }, null));
  const companies = await all((page) => services.employers.directory("", page));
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

type G = typeof globalThis & { __ecSitemap?: { at: number; entries: Promise<MetadataRoute.Sitemap> } };

/** Drop the cached sitemap (tests). */
export function resetSitemapCache(): void {
  delete (globalThis as G).__ecSitemap;
}

/**
 * Public pages for search engines: static pages, live jobs, employers, discipline and location
 * landing pages. Never private areas, gone jobs or engineer profiles. Built at most once per
 * SITEMAP_TTL_MS per server (concurrent requests share one build; a failed build is not kept).
 */
export async function buildSitemap(): Promise<MetadataRoute.Sitemap> {
  const g = globalThis as G;
  const cached = g.__ecSitemap;
  if (cached && Date.now() - cached.at < SITEMAP_TTL_MS) return cached.entries;
  const entries = getServices().then(build);
  const slot = { at: Date.now(), entries };
  g.__ecSitemap = slot;
  entries.catch(() => {
    if (g.__ecSitemap === slot) delete g.__ecSitemap;
  });
  return entries;
}
