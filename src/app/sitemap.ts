import type { MetadataRoute } from "next";
import { SITE } from "@/lib/site";

export default function sitemap(): MetadataRoute.Sitemap {
  return ["", "/design", "/numbers", "/privacy"].map((path) => ({ url: SITE.url + path }));
}
