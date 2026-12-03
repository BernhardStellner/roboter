import { normalizeSettings, type AdminSettings, type ProductData } from "@/lib/admin/types";
import { mergeProducts } from "@/lib/products/merge";
import type { Product } from "@/lib/products/types";

/**
 * Von ROTH im Admin gepflegte Daten. Sie liegen als JSON im Ordner /daten/ auf dem Webspace
 * (geschrieben vom PHP-Admin) und werden im Browser geladen. Fehlen sie, gelten die Startwerte.
 */
export interface SiteData {
  settings: AdminSettings;
  productData: ProductData;
  products: Product[];
}

async function getJson<T>(url: string): Promise<T | null> {
  try {
    const r = await fetch(url, { cache: "no-store" });
    return r.ok ? ((await r.json()) as T) : null;
  } catch {
    return null;
  }
}

let cached: Promise<SiteData> | null = null;

export function loadSiteData(fresh = false): Promise<SiteData> {
  if (!cached || fresh) {
    cached = (async () => {
      const [s, p] = await Promise.all([getJson<Partial<AdminSettings>>("/daten/einstellungen.json"), getJson<Partial<ProductData>>("/daten/produkte.json")]);
      const productData: ProductData = { overrides: p?.overrides && typeof p.overrides === "object" ? p.overrides : {}, custom: Array.isArray(p?.custom) ? p.custom : [] };
      return { settings: normalizeSettings(s), productData, products: mergeProducts(productData) };
    })();
  }
  return cached;
}
