import { NextResponse, type NextRequest } from "next/server";
import { href } from "@/lib/routes";
import { getServices } from "@/services";

const GONE = new Set(["expired", "closed", "removed"]);
// One path segment after /jobs; the landing pages and /jobs/<slug>/... have more.
const JOB_PATH = /^\/jobs\/([^/]+)\/?$/;
const MAX_SLUG = 200;

function decodeSlug(raw: string): string | null {
  try {
    return decodeURIComponent(raw);
  } catch {
    return null; // malformed percent-escape: let the page answer (404)
  }
}

/**
 * Gone jobs answer 410: `/jobs/<slug>` for an expired, closed or removed job is rewritten to
 * `/jobs/<slug>/gone` with status 410 (App Router pages cannot set a status themselves).
 * Runs on the Node runtime so the mock store it reads is the one pages render from.
 */
export async function middleware(req: NextRequest): Promise<NextResponse> {
  const m = JOB_PATH.exec(req.nextUrl.pathname);
  const slug = m ? decodeSlug(m[1]!) : null;
  if (slug && slug.length <= MAX_SLUG) {
    let status: string | null = null;
    try {
      status = await (await getServices(req)).jobs.status(slug);
    } catch {
      // A failed lookup is not this gate's to report: the page renders (or shows its error page).
    }
    if (status && GONE.has(status)) {
      return NextResponse.rewrite(new URL(href("jobs.gone", { slug }), req.url), { status: 410 });
    }
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/jobs/:slug"],
  runtime: "nodejs",
};
