import type { MetadataRoute } from "next";
import { buildSitemap } from "@/features/site/sitemap";

/** /sitemap.xml: public pages only, cached for an hour (see buildSitemap). */
export default function sitemap(): Promise<MetadataRoute.Sitemap> {
  return buildSitemap();
}
