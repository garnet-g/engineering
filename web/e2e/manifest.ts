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

/** Engineer profiles by visibility (src/mock/fixtures/profiles.ts). */
export const PUBLIC_PROFILE = "amina-otieno";
export const OWN_PROFILE = "wanjiru-kamau"; // the demo engineer's, public
export const EMPLOYERS_PROFILE = "mercy-njeri";
export const HIDDEN_PROFILE = "james-mwangi";

function everyone(path: string, status = 200): Case[] {
  return EVERYONE.map((as) => ({ path, as, status }));
}

/** One status for the employer accounts (Mara Structures, verified), another for everyone else. */
function employersOnly(path: string): Case[] {
  return EVERYONE.map((as) => ({ path, as, status: as.startsWith("employer_") ? 200 : 404 }));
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
  // Task 6
  ...everyone("/companies"),
  ...everyone("/companies?q=%3Cscript%3E&page=-3"),
  ...everyone("/companies?page=999999"),
  ...everyone("/companies/mara-structures"),
  ...everyone("/companies/maji-works"),
  ...everyone("/companies/no-such-company", 404),
  ...everyone(`/engineers/${PUBLIC_PROFILE}`),
  ...everyone(`/engineers/${OWN_PROFILE}`),
  ...employersOnly(`/engineers/${EMPLOYERS_PROFILE}`),
  ...everyone(`/engineers/${HIDDEN_PROFILE}`, 404),
  ...everyone("/engineers/no-such-engineer", 404),
  ...everyone("/pricing"),
  ...everyone("/billing/checkout/growth"),
  ...everyone("/billing/checkout/free", 404),
  ...everyone("/billing/checkout/nope", 404),
  ...everyone("/about"),
  ...everyone("/contact"),
  ...everyone(`/contact?topic=report&job=${LIVE_SLUG}`),
  ...everyone("/contact?topic=%3Cscript%3E&job=..%2F..%2Fetc"),
  ...everyone("/terms"),
  ...everyone("/privacy"),
  ...everyone("/help"),
  ...everyone("/too-many-requests", 429),
  ...everyone("/maintenance", 503),
  ...everyone("/no-such-page", 404),
  ...everyone("/sitemap.xml"),
  ...everyone("/robots.txt"),
];

/** Route files the walk does not visit (route patterns as in the file tree, groups removed). */
export const EXEMPT: string[] = [];
