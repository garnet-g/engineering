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

/** Longest directory search kept; longer input is cut to this. */
export const MAX_COMPANY_QUERY = 100;
