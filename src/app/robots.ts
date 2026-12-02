import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  const base = process.env.NEXT_PUBLIC_SITE_URL || "https://roboter.roth-wt.com";
  return {
    // Kundenprojekte, Planer-Zustände, Admin und API dürfen nicht indexiert werden
    rules: [{ userAgent: "*", allow: "/", disallow: ["/admin", "/api", "/planer", "/projekt"] }],
    sitemap: `${base}/sitemap.xml`,
  };
}
