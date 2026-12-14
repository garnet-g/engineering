/** Absolute base for canonical, Open Graph, sitemap and robots URLs: SITE_URL, else the local dev server. */
export function siteUrl(): URL {
  try {
    return new URL(process.env.SITE_URL || "http://localhost:3000");
  } catch {
    return new URL("http://localhost:3000");
  }
}

/** An absolute URL on this site for a path built by href(). */
export function absoluteUrl(path: string): string {
  return new URL(path, siteUrl()).href;
}
