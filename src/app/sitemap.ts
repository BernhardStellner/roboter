import type { MetadataRoute } from "next";

export default function sitemap(): MetadataRoute.Sitemap {
  const base = process.env.NEXT_PUBLIC_SITE_URL || "https://roboter.roth-wt.com";
  return [{ url: `${base}/`, changeFrequency: "monthly", priority: 1 }];
}
