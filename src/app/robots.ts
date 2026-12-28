import type { MetadataRoute } from "next";
import { SITE } from "@/lib/site";

// Private pages say themselves that they don't want to be listed. Blocking
// them here would keep search engines from reading that.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: "/api/" },
    sitemap: `${SITE.url}/sitemap.xml`,
  };
}
