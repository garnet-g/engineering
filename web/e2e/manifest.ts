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

/** Seeded mock email links (src/mock/fixtures/users.ts). */
export const VERIFY_TOKEN = "demo-verify-link-0001-aaaaaaaaaaaaaaaa";
export const EXPIRED_VERIFY_TOKEN = "demo-expired-verify-link-0001-bbbbbbbb";
export const EXPIRED_RESET_TOKEN = "demo-expired-reset-link-0001-cccccccccc";

/** Sign-in and sign-up pages: visitors see them, signed-in users are sent to their dashboard. */
function visitorsOnly(path: string): Case[] {
  return EVERYONE.map((as) => ({ path, as, status: as === "anon" ? 200 : 307 }));
}

/** One status for the employer accounts (Mara Structures, verified), another for everyone else. */
function employersOnly(path: string): Case[] {
  return EVERYONE.map((as) => ({ path, as, status: as.startsWith("employer_") ? 200 : 404 }));
}

/** Engineer pages: the demo engineer gets `ok`, visitors go to login, every other account gets 403. */
function engineerOnly(path: string, ok = 200): Case[] {
  return EVERYONE.map((as) => ({ path, as, status: as === "engineer" ? ok : as === "anon" ? 307 : 403 }));
}

/** Seeded applications (src/mock/fixtures/engineer.ts): the demo engineer's, and another engineer's. */
export const OWN_APPLICATION = "a-seed-geotech";
export const OTHER_APPLICATION = "a-seed-amina";

/** A key that was never issued (the mock upload route answers 404 for it, to everyone). */
export const UNKNOWN_UPLOAD_KEY = `up_${"a".repeat(32)}`;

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
  // Task 7: authentication. Pages that need a pending step (2FA, role choice) or an unverified
  // account redirect everyone here: visitors to /login or /register, the (verified) demo accounts on
  // to their dashboard, never to /login.
  ...visitorsOnly("/login"),
  ...visitorsOnly("/login?next=%2F%2Fevil.com"),
  ...visitorsOnly("/register"),
  ...visitorsOnly("/register/engineer"),
  ...visitorsOnly("/register/employer"),
  ...everyone("/login/2fa", 307),
  ...everyone("/register/complete", 307),
  ...everyone("/verify/email", 307),
  ...everyone("/verify/phone", 307),
  ...everyone(`/verify/email/${VERIFY_TOKEN}`),
  ...everyone(`/verify/email/${EXPIRED_VERIFY_TOKEN}`),
  ...everyone("/verify/email/%3Cscript%3Ealert(1)%3C%2Fscript%3E"),
  ...everyone("/forgot-password"),
  ...everyone(`/reset-password/${EXPIRED_RESET_TOKEN}`),
  ...everyone("/reset-password/x"),
  // Social sign-in is a POST (flows.spec.ts); a GET changes nothing for anyone.
  ...everyone("/oauth/google", 405),
  ...everyone("/oauth/facebook", 404),
  // Task 8: profile builder, apply flow, uploads.
  ...engineerOnly("/me/profile"),
  ...engineerOnly("/me/profile?saved=%3Cscript%3E"),
  ...engineerOnly("/me/profile/basics"),
  ...engineerOnly("/me/profile/certifications"),
  ...engineerOnly("/me/profile/no-such-step", 404),
  ...engineerOnly(`/jobs/${LIVE_SLUG}/apply`),
  ...engineerOnly(`/jobs/${EXPIRED_SLUG}/apply`, 307), // back to the job page, which answers 410
  // The confirmation is below the middleware rule (/jobs/*/apply is one page), so its own guard
  // answers: login for visitors, the 403 page (a redirect) for other roles, and the apply page for
  // an engineer who has not applied.
  ...everyone(`/jobs/${LIVE_SLUG}/apply/done`, 307),
  ...everyone("/api/uploads/sign", 405), // POST only
  ...everyone(`/api/mock-upload/${UNKNOWN_UPLOAD_KEY}`, 404),
  // Task 9: engineer dashboard, applications, saved jobs, alerts. Another engineer's application is
  // 404 for the demo engineer (never 403), like an unknown one.
  ...engineerOnly("/me"),
  ...engineerOnly("/me/applications"),
  ...engineerOnly("/me/applications?status=%3Cscript%3E&page=-3"),
  ...engineerOnly("/me/applications?status=rejected&page=999999"),
  ...engineerOnly(`/me/applications/${OWN_APPLICATION}`),
  ...engineerOnly(`/me/applications/${OWN_APPLICATION}?confirm=withdraw&done=%3Cscript%3E`),
  ...engineerOnly(`/me/applications/${OTHER_APPLICATION}`, 404),
  ...engineerOnly("/me/applications/no-such-application", 404),
  ...engineerOnly("/me/applications/..%2F..%2Fadmin", 404),
  ...engineerOnly("/me/saved"),
  ...engineerOnly("/me/saved?page=abc"),
  ...engineerOnly("/me/alerts"),
  ...engineerOnly("/me/alerts?from=discipline%3Dcivil%26location%3Dnairobi"),
  ...engineerOnly("/me/alerts?from=q%3D%253Cscript%253E%26discipline%3D__proto__%26page%3D-1&done=%3Cb%3E"),
];

/** Route files the walk does not visit (route patterns as in the file tree, groups removed). */
export const EXEMPT: string[] = [];
