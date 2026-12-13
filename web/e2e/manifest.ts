/**
 * Every route the app serves, with the status each visitor should get. Each task appends a Case for
 * every page or route it adds; the smoke project fails when a `page.tsx` or `route.ts` is in
 * neither MANIFEST nor EXEMPT. Statuses are for the request itself (redirects are not followed).
 */

export type Account = "engineer" | "employer_owner" | "employer_recruiter" | "employer_viewer" | "admin";
export type Who = Account | "anon";
export type Case = { path: string; as: Who; status: number };

export const ACCOUNTS: readonly Account[] = ["engineer", "employer_owner", "employer_recruiter", "employer_viewer", "admin"];
export const EVERYONE: readonly Who[] = ["anon", ...ACCOUNTS];

export const LIVE_SLUG = "electrical-design-engineer-savanna-grid";
export const EXPIRED_SLUG = "site-engineer-drainage-kilele-construction";

function everyone(path: string, status = 200): Case[] {
  return EVERYONE.map((as) => ({ path, as, status }));
}

export const MANIFEST: Case[] = [
  ...everyone("/"),
  ...everyone("/jobs"),
  ...everyone("/jobs?page=-3"),
  ...everyone("/jobs/discipline/civil"),
  ...everyone("/jobs/discipline/astrology", 404),
  ...everyone("/jobs/location/remote"),
  ...everyone("/jobs/location/atlantis", 404),
  ...everyone(`/jobs/${LIVE_SLUG}`),
  ...everyone("/jobs/no-such-role", 404),
  ...everyone(`/jobs/${EXPIRED_SLUG}`, 410),
  ...everyone(`/jobs/${EXPIRED_SLUG}/gone`, 410),
  ...everyone(`/jobs/${LIVE_SLUG}/gone`, 307), // a live job's gone page redirects to the job
  ...everyone("/forbidden", 403),
  ...everyone("/dev"),
  ...everyone("/dev/styleguide"),
  ...everyone("/dev/styleguide/engineer"),
  ...everyone("/dev/styleguide/nope", 404),
];

/** Route files the walk does not visit (route patterns as in the file tree, groups removed). */
export const EXEMPT: string[] = [];
