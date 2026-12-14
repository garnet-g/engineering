import { MAX_COMPANY_QUERY } from "@/contracts/companies";
import { MAX_PAGE } from "@/contracts/jobs";

export type DirectoryQuery = { q: string; page: number };
type Params = Record<string, string | string[] | undefined>;

function one(v: string | string[] | undefined): string {
  return typeof v === "string" ? v : "";
}

/**
 * The directory's `q` and `page` from the URL. Never throws: a repeated or missing value is empty,
 * control characters are dropped, `q` is cut to MAX_COMPANY_QUERY, and `page` is 1..MAX_PAGE (else 1).
 */
export function parseDirectoryQuery(params: Params): DirectoryQuery {
  const q = one(params.q).replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, MAX_COMPANY_QUERY);
  const raw = one(params.page);
  const n = /^\d{1,6}$/.test(raw) ? Number(raw) : 1;
  return { q, page: n >= 1 && n <= MAX_PAGE ? n : 1 };
}
