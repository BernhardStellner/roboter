import type { MetadataRoute } from "next";

export const dynamic = "force-static";

export default function robots(): MetadataRoute.Robots {
  const base = process.env.NEXT_PUBLIC_SITE_URL || "https://roboter.roth-wt.com";
  return {
    // Planer, Admin und API dürfen nicht indexiert werden
    rules: [{ userAgent: "*", allow: "/", disallow: ["/admin/", "/admin-api/", "/daten/", "/planer/"] }],
    sitemap: `${base}/sitemap.xml`,
  };
}
