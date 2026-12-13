import { NextResponse, type NextRequest } from "next/server";
import { href } from "@/lib/routes";
import { getServices } from "@/services";

const GONE = new Set(["expired", "closed", "removed"]);
// /jobs/<slug> and /jobs/<slug>/gone; the landing pages and other /jobs/<slug>/... paths are not matched.
const JOB_PATH = /^\/jobs\/([^/]+)(\/gone)?\/?$/;
const MAX_SLUG = 200;
/** How long the status lookup may take before the request goes through unchanged. */
export const STATUS_TIMEOUT_MS = 1500;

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
 * Gone jobs answer 410: `/jobs/<slug>` for an expired, closed or removed job is rewritten to
 * `/jobs/<slug>/gone` with status 410 (App Router pages cannot set a status themselves), and a
 * direct visit to `/jobs/<slug>/gone` gets the same 410. Runs on the Node runtime so the mock store
 * it reads is the one pages render from.
 */
export async function middleware(req: NextRequest): Promise<NextResponse> {
  const m = JOB_PATH.exec(req.nextUrl.pathname);
  const slug = m ? decodeSlug(m[1]!) : null;
  if (slug && slug.length <= MAX_SLUG) {
    const status = await lookupStatus(req, slug);
    if (status && GONE.has(status)) {
      return NextResponse.rewrite(new URL(href("jobs.gone", { slug }), req.url), { status: 410 });
    }
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/jobs/:slug", "/jobs/:slug/gone"],
  runtime: "nodejs",
};
