const DEV_FALLBACK = "http://localhost:3000";

function parsed(raw: string | undefined): URL | null {
  if (!raw) return null;
  try {
    const u = new URL(raw);
    return u.protocol === "https:" || u.protocol === "http:" ? u : null;
  } catch {
    return null;
  }
}

/**
 * Absolute base for canonical, Open Graph, sitemap and robots URLs: SITE_URL. In production a
 * missing or invalid SITE_URL throws (instrumentation checks it at build and start-up); elsewhere
 * the local dev server is the fallback.
 */
export function siteUrl(): URL {
  const u = parsed(process.env.SITE_URL);
  if (u) return u;
  if (process.env.NODE_ENV === "production") {
    throw new Error("SITE_URL must be set to the site's public http(s) origin in production (e.g. https://engineers.example)");
  }
  return new URL(DEV_FALLBACK);
}

/** Throws when siteUrl() would (production without a valid SITE_URL). For start-up and build. */
export function assertSiteUrl(): void {
  siteUrl();
}

/** An absolute URL on this site for a path built by href(). */
export function absoluteUrl(path: string): string {
  return new URL(path, siteUrl()).href;
}
