import {
  DEFAULT_FILTERS,
  DISCIPLINES,
  JOB_TYPES,
  LOCATIONS,
  MAX_PAGE,
  MAX_QUERY,
  MAX_SALARY,
  POSTED_WITHIN,
  SORTS,
  type JobFilters,
  type PostedWithin,
} from "@/contracts/jobs";

/** Id of the results heading; focus moves there after a client navigation. */
export const RESULTS_TITLE_ID = "results-title";
/** Id of the results region; it gets aria-busy while a navigation is pending. */
export const RESULTS_ID = "job-results";

/** Next's `searchParams` shape. */
export type SearchParams = Record<string, string | string[] | undefined>;

/** URLSearchParams as Next gives them to a page: one string, or an array for a repeated key. */
export function searchParamsRecord(params: URLSearchParams): SearchParams {
  const out: Record<string, string | string[]> = {};
  for (const [key, value] of params) {
    const prev = out[key];
    out[key] = prev === undefined ? value : Array.isArray(prev) ? [...prev, value] : [prev, value];
  }
  return out;
}

/** The first value of a param, or undefined. Anything that is not a string is ignored. */
function first(sp: SearchParams, key: string): string | undefined {
  const v = sp[key];
  const one = Array.isArray(v) ? v[0] : v;
  return typeof one === "string" ? one : undefined;
}

/** A non-negative whole number in 0..limit, or null. An over-long run of digits gives `limit`. */
function intArg(value: string | undefined, limit: number): number | null {
  if (value === undefined) return null;
  const v = value.trim();
  if (!/^[0-9]+$/.test(v)) return null;
  if (v.length > String(limit).length) return limit;
  return Math.min(Number(v), limit);
}

function choice<T extends string>(value: string | undefined, options: Readonly<Record<T, string>>): T | null {
  if (value === undefined) return null;
  const key = value.trim().toLowerCase();
  return /^[a-z-]+$/.test(key) && Object.hasOwn(options, key) ? (key as T) : null;
}

/** Drop control, format and separator characters (other than space), collapse whitespace, cut to 100. */
function cleanQuery(value: string | undefined): string {
  if (value === undefined) return "";
  const printable = Array.from(value.replace(/\s+/g, " "))
    .filter((ch) => ch === " " || !/[\p{C}\p{Z}]/u.test(ch))
    .join("");
  const collapsed = printable.replace(/ +/g, " ").trim();
  return Array.from(collapsed).slice(0, MAX_QUERY).join("").trim();
}

/**
 * Read filters from query params (port of `JobFilters.from_args`). Never throws: a missing, unknown or
 * malformed value falls back to its default; the first value of a repeated param wins; `q` is cleaned
 * and cut to 100 characters; `page` is 1..100000.
 */
export function parseJobFilters(sp: SearchParams): JobFilters {
  try {
    const remote = first(sp, "remote")?.trim().toLowerCase();
    const posted = intArg(first(sp, "posted_within"), 10_000);
    return {
      q: cleanQuery(first(sp, "q")),
      discipline: choice(first(sp, "discipline"), DISCIPLINES),
      location: choice(first(sp, "location"), LOCATIONS),
      type: choice(first(sp, "type"), JOB_TYPES),
      remote: remote === "1" || remote === "true" || remote === "on" || remote === "yes",
      salaryMin: intArg(first(sp, "salary_min"), MAX_SALARY) || null,
      salaryMax: intArg(first(sp, "salary_max"), MAX_SALARY) || null,
      postedWithin: posted !== null && Object.hasOwn(POSTED_WITHIN, posted) ? (posted as PostedWithin) : null,
      sort: choice(first(sp, "sort"), SORTS) ?? "newest",
      page: Math.min(MAX_PAGE, Math.max(1, intArg(first(sp, "page"), MAX_PAGE) || 1)),
    };
  } catch {
    // A hostile params object must never break the page.
    return { ...DEFAULT_FILTERS };
  }
}

const URL_NAMES: Record<keyof JobFilters, string> = {
  q: "q",
  discipline: "discipline",
  location: "location",
  type: "type",
  remote: "remote",
  salaryMin: "salary_min",
  salaryMax: "salary_max",
  postedWithin: "posted_within",
  sort: "sort",
  page: "page",
};

export type FilterOverrides = { [K in keyof JobFilters]?: JobFilters[K] | null };

/**
 * Query params for a link to these filters, without defaults. Pass a field as null to drop it,
 * e.g. `filtersToQuery(f, { page: null })`.
 */
export function filtersToQuery(f: JobFilters, overrides: FilterOverrides = {}): Record<string, string> {
  const values: FilterOverrides = { ...f, ...overrides };
  const out: Record<string, string> = {};
  for (const key of Object.keys(URL_NAMES) as (keyof JobFilters)[]) {
    const v = values[key];
    if (v === null || v === undefined || v === "" || v === false) continue;
    if ((key === "sort" && v === "newest") || (key === "page" && v === 1)) continue;
    out[URL_NAMES[key]] = v === true ? "1" : String(v);
  }
  return out;
}

/** True when anything other than the page or sort differs from the default. */
export function isFiltered(f: JobFilters): boolean {
  return (Object.keys(DEFAULT_FILTERS) as (keyof JobFilters)[]).some(
    (k) => k !== "page" && k !== "sort" && f[k] !== DEFAULT_FILTERS[k],
  );
}

/** How many of the filters in the mobile sheet (location, type, salary, posted) are set. */
export function sheetFilterCount(f: JobFilters): number {
  return [f.location, f.type, f.salaryMin, f.postedWithin].filter((v) => v !== null).length;
}

/** "Civil engineering jobs in Nairobi", "Remote software engineering jobs", "Engineering jobs". */
export function listHeading(f: JobFilters): string {
  const discipline = f.discipline ? DISCIPLINES[f.discipline] : null;
  const place = f.location === "remote" || (f.remote && !f.location) ? "remote" : f.location ? LOCATIONS[f.location] : null;
  if (discipline && place === "remote") return `Remote ${discipline.toLowerCase()} engineering jobs`;
  if (discipline && place) return `${discipline} engineering jobs in ${place}`;
  if (discipline) return `${discipline} engineering jobs`;
  if (place === "remote") return "Remote engineering jobs";
  if (place) return `Engineering jobs in ${place}`;
  return "Engineering jobs";
}
