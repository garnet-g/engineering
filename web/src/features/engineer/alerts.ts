import { JOB_TYPES, POSTED_WITHIN, type JobFilters } from "@/contracts/jobs";
import { formatMoney } from "@/lib/format";
import { filtersToQuery, listHeading, parseJobFilters, searchParamsRecord, type SearchParams } from "@/features/jobs/filters";

/** Longest `?from=` query the alerts page reads; anything longer is ignored. */
export const MAX_FROM = 1000;

/** The search an alert stores: page and sort reset (they do not change which jobs match). */
export function alertFiltersOf(f: JobFilters): JobFilters {
  return { ...f, page: 1, sort: "newest" };
}

/**
 * Filters to prefill the "create alert" form, from `?from=<job search query string>` (the link on
 * the job list). Always re-parsed with parseJobFilters, never used raw; a missing, repeated, non-string
 * or over-long value gives the default (empty) search.
 */
export function filtersFromParam(sp: SearchParams): JobFilters {
  const from = sp.from;
  const raw = typeof from === "string" && from.length <= MAX_FROM ? from : "";
  let params: URLSearchParams;
  try {
    params = new URLSearchParams(raw);
  } catch {
    params = new URLSearchParams();
  }
  return alertFiltersOf(parseJobFilters(searchParamsRecord(params)));
}

/** Form field names the alert form posts (the job search's URL names). */
export const ALERT_FIELDS = ["q", "discipline", "location", "type", "remote", "salary_min", "salary_max", "posted_within"] as const;

/** Filters from a posted alert form: only the known fields, strings only, then parseJobFilters. */
export function filtersFromForm(fd: FormData): JobFilters {
  const sp: Record<string, string> = {};
  for (const name of ALERT_FIELDS) {
    const v = fd.get(name);
    if (typeof v === "string") sp[name] = v;
  }
  return alertFiltersOf(parseJobFilters(sp));
}

/** "Civil engineering jobs in Nairobi", plus the words searched for: the alert's title. */
export function alertTitle(f: JobFilters): string {
  const heading = listHeading(f);
  return f.q ? `${heading} matching “${f.q}”` : heading;
}

/** The other filters, in plain words (type, salary, posted within). */
export function alertDetails(f: JobFilters): string[] {
  const out: string[] = [];
  if (f.type) out.push(JOB_TYPES[f.type]);
  if (f.remote && f.location !== "remote" && f.location) out.push("Remote only");
  if (f.salaryMin) out.push(`From ${formatMoney({ amount: f.salaryMin, currency: "KES" }, { compact: true })} a month`);
  if (f.salaryMax) out.push(`Up to ${formatMoney({ amount: f.salaryMax, currency: "KES" }, { compact: true })} a month`);
  if (f.postedWithin) out.push(POSTED_WITHIN[f.postedWithin]);
  return out;
}

/** Query for the job list showing what the alert finds. */
export function alertQuery(f: JobFilters): Record<string, string> {
  return filtersToQuery(f, { page: null, sort: null });
}

