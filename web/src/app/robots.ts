import type { MetadataRoute } from "next";
import { absoluteUrl } from "@/lib/site-url";

/** Keep crawlers out of signed-in areas, dev tools and the API. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/me", "/employer", "/admin", "/dev", "/api", "/billing"] }],
    sitemap: absoluteUrl("/sitemap.xml"),
  };
}
