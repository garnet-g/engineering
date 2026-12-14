/**
 * Runs once when a server starts (and during `next build`). Fails a production build or start
 * without a valid SITE_URL (canonical, sitemap and robots URLs depend on it). Fails start-up when
 * SESSION_SECRET is missing or short outside mock mode (delta 5), instead of failing on the first
 * signed-in request; that check is skipped during `next build`, which never serves a session.
 */
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME && process.env.NEXT_RUNTIME !== "nodejs") return;
  const { assertSiteUrl } = await import("@/lib/site-url");
  assertSiteUrl();
  if (process.env.NEXT_PHASE === "phase-production-build") return;
  const { sessionPassword } = await import("@/lib/auth/secret");
  sessionPassword();
}
