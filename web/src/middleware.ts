import { NextResponse, type NextRequest } from "next/server";
import type { CurrentUser } from "@/contracts/auth";
import { currentUserFromRequest } from "@/lib/auth/current-user";
import { evaluate, matchRule, normalisePath, PATH_HEADER } from "@/lib/auth/rules";
import { loginUrl, safeNext } from "@/lib/auth/safe-next";
import { readSession, SESSION_COOKIE, sessionOptions } from "@/lib/auth/session";
import { isSameOrigin } from "@/lib/csrf";
import { isMockMode } from "@/lib/mode";
import { href, roleDashboard } from "@/lib/routes";
import { getServices } from "@/services";

const GONE = new Set(["expired", "closed", "removed"]);
// /jobs/<slug> and /jobs/<slug>/gone; the landing pages and other /jobs/<slug>/... paths are not matched.
const JOB_PATH = /^\/jobs\/([^/]+)(\/gone)?\/?$/;
const MAX_SLUG = 200;
/** How long the status lookup may take before the request goes through unchanged. */
export const STATUS_TIMEOUT_MS = 1500;
const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);
// A path that no page answers: rewriting there renders the not-found page with 404.
const NOT_FOUND_PATH = "/_not-found";
/** Error pages served with their status (pages cannot set one), and a Retry-After in seconds. */
const STATUS_PAGES: Record<string, { code: number; retryAfter: number }> = {
  [href("errors.too_many")]: { code: 429, retryAfter: 60 },
  [href("errors.maintenance")]: { code: 503, retryAfter: 600 },
};

function decodeSlug(raw: string): string | null {
  try {
    return decodeURIComponent(raw);
  } catch {
    return null; // malformed percent-escape: let the page answer (404)
  }
}

/** The job's status, or null when the lookup fails or takes longer than STATUS_TIMEOUT_MS. */
async function lookupStatus(req: NextRequest, slug: string): Promise<string | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), STATUS_TIMEOUT_MS);
  });
  try {
    const lookup = getServices(req).then((s) => s.jobs.status(slug));
    lookup.catch(() => {}); // a late failure after the timeout must not go unhandled
    return await Promise.race([lookup, timeout]);
  } catch {
    // A failed lookup is not this gate's to report: the page renders (or shows its error page).
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * The signed-in user, null when anonymous, or "error" when the lookup failed (backend down, the
 * server_error scenario). On error the request goes on to the page, whose own guard fails closed.
 */
async function lookupUser(req: NextRequest): Promise<CurrentUser | null | "error"> {
  try {
    return await currentUserFromRequest(req);
  } catch {
    return "error";
  }
}

/**
 * A genuine Server Action call: a POST carrying Next's action header. Only the *form* of a refusal
 * depends on this; the route rules run for every request whatever its headers say.
 */
function isServerAction(req: NextRequest): boolean {
  return req.method.toUpperCase() === "POST" && req.headers.has("next-action");
}

/**
 * A refusal an action call can follow. The client's action fetch cannot use a 3xx (fetch follows it
 * and gets an HTML page), but it navigates to `x-action-redirect` when no RSC body comes back.
 */
function actionRedirect(path: string, status: number): NextResponse {
  return new NextResponse(status === 401 ? "Sign in required" : "Forbidden", {
    status,
    headers: { "content-type": "text/plain; charset=utf-8", "x-action-redirect": `${path};push` },
  });
}

/** A signed-in session whose user is gone (revoked, closed, suspended): drop the cookie. */
async function clearStaleSession(req: NextRequest, res: NextResponse): Promise<void> {
  const session = await readSession(req.cookies.get(SESSION_COOKIE)?.value);
  if (!session.userId) return; // anonymous, or a pending (2FA) session that is still in use
  res.cookies.set(SESSION_COOKIE, "", { ...sessionOptions().cookieOptions, maxAge: 0 });
}

/** Gone jobs answer 410 on `/jobs/<slug>` and on a direct visit to `/jobs/<slug>/gone`. */
async function goneRewrite(req: NextRequest, forward: Headers): Promise<NextResponse | null> {
  const m = JOB_PATH.exec(req.nextUrl.pathname);
  const slug = m ? decodeSlug(m[1]!) : null;
  if (!slug || slug.length > MAX_SLUG) return null;
  const status = await lookupStatus(req, slug);
  if (!status || !GONE.has(status)) return null;
  return NextResponse.rewrite(new URL(href("jobs.gone", { slug }), req.url), { status: 410, request: { headers: forward } });
}

async function route(req: NextRequest, forward: Headers): Promise<NextResponse> {
  const { pathname, search } = req.nextUrl;
  const method = req.method.toUpperCase();
  const here = pathname + search;
  const rewrite = (path: string, status: number) =>
    NextResponse.rewrite(new URL(path, req.url), { status, request: { headers: forward } });

  // 1. Unsafe methods must come from this site (Server Actions and route handlers alike). Next's own
  //    action check lets a request with no Origin through and answers a mismatch with a 500.
  if (!SAFE_METHODS.has(method) && !isSameOrigin(req)) {
    return new NextResponse("Cross-origin request refused", { status: 403, headers: { "content-type": "text/plain" } });
  }

  // 2. /dev exists only with mock services; everything below it is 404 otherwise.
  const rule = matchRule(pathname);
  if (rule?.check.kind === "mock") {
    return isMockMode() ? NextResponse.next({ request: { headers: forward } }) : rewrite(NOT_FOUND_PATH, 404);
  }

  // 3. The error pages answer with their own status however they are reached.
  const normal = normalisePath(pathname).replace(/(.)\/$/, "$1");
  if (normal === href("errors.forbidden")) return rewrite(href("errors.forbidden"), 403);
  const status = STATUS_PAGES[normal];
  if (status) {
    const res = rewrite(normal, status.code);
    res.headers.set("Retry-After", String(status.retryAfter));
    return res;
  }

  // 4. Guarded areas, for every request (a Next-Action header changes how a refusal looks, never
  //    whether the rules run). A genuine action gets a refusal its client can follow; the action's
  //    own guard checks again.
  if (rule) {
    const user = await lookupUser(req);
    if (user !== "error") {
      const verdict = evaluate(rule.check, user, { mock: isMockMode() });
      const action = isServerAction(req);
      let res: NextResponse | null = null;
      if (verdict === "login") {
        res = action
          ? actionRedirect(loginUrl(here), 401)
          : // 303 for a plain form POST, so the browser fetches the login page instead of re-posting to it.
            NextResponse.redirect(new URL(loginUrl(here), req.url), SAFE_METHODS.has(method) ? 307 : 303);
        await clearStaleSession(req, res);
      } else if (verdict === "forbidden") {
        res = action ? actionRedirect(href("errors.forbidden"), 403) : rewrite(href("errors.forbidden"), 403);
      } else if (verdict === "notfound") {
        res = rewrite(NOT_FOUND_PATH, 404);
      }
      if (res) return res;
    }
  }

  // 5. A signed-in user visiting /login goes to `next` (if safe) or their dashboard.
  if (normalisePath(pathname) === href("auth.login") && method === "GET" && req.cookies.has(SESSION_COOKIE)) {
    const user = await lookupUser(req);
    if (user && user !== "error") {
      const dest = safeNext(req.nextUrl.searchParams.get("next"), roleDashboard(user.role));
      return NextResponse.redirect(new URL(dest, req.url), 307);
    }
    if (user === null) {
      const res = NextResponse.next({ request: { headers: forward } });
      await clearStaleSession(req, res);
      return res;
    }
  }

  // 6. Gone jobs: 410.
  return (await goneRewrite(req, forward)) ?? NextResponse.next({ request: { headers: forward } });
}

/**
 * First gate for every page and route (Node runtime, so it reads the same mock store and session
 * secret as render). In order: the origin check on unsafe methods, the /dev gate, the 403, 429 and 503 pages,
 * ROUTE_RULES (anonymous: login with a safeNext'd `next`; wrong role: 403 rewrite), signed-in
 * visits to /login, and the 410 rewrite for gone jobs. Every response to a request carrying
 * `ec_session` is `Cache-Control: private, no-store`; without it, `x-ec-public: 1` (the service
 * worker caches only those). Pages, layouts and actions check again (guards.ts).
 */
export async function middleware(req: NextRequest): Promise<NextResponse> {
  const forward = new Headers(req.headers);
  forward.set(PATH_HEADER, req.nextUrl.pathname + req.nextUrl.search);
  const res = await route(req, forward);
  if (req.cookies.has(SESSION_COOKIE)) {
    res.headers.set("Cache-Control", "private, no-store");
    res.headers.delete("x-ec-public");
  } else {
    res.headers.set("x-ec-public", "1");
  }
  return res;
}

export const config = {
  // Everything except build assets, fonts and the root files the service worker and browser fetch.
  matcher: ["/((?!_next/static|_next/image|fonts/|favicon\\.ico|sw\\.js|manifest\\.webmanifest).*)"],
  runtime: "nodejs",
};
