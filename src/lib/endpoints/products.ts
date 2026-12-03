import { loadSiteData } from "@/lib/site-data";

/** Aktive Produkte und öffentliche Preisregeln für die Empfehlung */
export async function GET() {
  const { products, settings } = await loadSiteData();
  return Response.json({
    products: products.filter((p) => p.active && p.salesMode !== "unavailable"),
    settings: { installation: settings.installation, reserveBasePercent: settings.reserveBasePercent, reserveByBrand: settings.reserveByBrand ?? {} },
  });
}
