/**
 * An employer's public record. `website` and `logo` are URLs or null; `about` is plain text (never
 * HTML). `openJobs` counts the company's live jobs only.
 */
export type Company = {
  id: string;
  slug: string;
  name: string;
  industry: string;
  /** Head-count band as shown, e.g. "51 to 200 people". */
  size: string;
  website: string | null;
  logo: string | null;
  about: string;
  verified: boolean;
  openJobs: number;
};

/** True when `v` has the shape of a Company (backend answers are checked before a page uses them). */
export function isCompany(v: unknown): v is Company {
  if (typeof v !== "object" || v === null || Array.isArray(v)) return false;
  const c = v as Record<string, unknown>;
  const str = (k: string) => typeof c[k] === "string";
  const strOrNull = (k: string) => c[k] === null || typeof c[k] === "string";
  return (
    ["id", "slug", "name", "industry", "size", "about"].every(str) &&
    (c.slug as string).length > 0 &&
    (c.name as string).length > 0 &&
    strOrNull("website") &&
    strOrNull("logo") &&
    typeof c.verified === "boolean" &&
    typeof c.openJobs === "number" &&
    Number.isFinite(c.openJobs) &&
    (c.openJobs as number) >= 0
  );
}

/** Longest directory search kept; longer input is cut to this. */
export const MAX_COMPANY_QUERY = 100;
