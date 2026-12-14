/**
 * Runs once when a server starts (and during `next build`). Fails a production build or start
 * without a valid SITE_URL (canonical, sitemap and robots URLs depend on it). Fails start-up when
 * SESSION_SECRET is missing or short outside mock mode (delta 5), instead of failing on the first
 * signed-in request, and warns (without failing) in production when TRUSTED_PROXY_HOPS is unset;
 * those start-up checks are skipped during `next build`, which never serves a request.
 */
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME && process.env.NEXT_RUNTIME !== "nodejs") return;
  const { assertSiteUrl } = await import("@/lib/site-url");
  assertSiteUrl();
  if (process.env.NEXT_PHASE === "phase-production-build") return;
  if (process.env.NODE_ENV === "production" && !process.env.TRUSTED_PROXY_HOPS?.trim()) {
    console.warn("[engineers-co] TRUSTED_PROXY_HOPS is not set: X-Forwarded-For is ignored and all visitors share one rate-limit bucket on public forms; set it to the number of trusted reverse proxies.");
  }
  const { sessionPassword } = await import("@/lib/auth/secret");
  sessionPassword();
}
