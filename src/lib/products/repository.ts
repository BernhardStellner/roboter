import "server-only";
import { getCustomProducts, getOverrides, uploadedProductImage } from "@/lib/admin/store";
import { PRODUCT_CATALOG } from "./catalog";
import { PRODUCT_IMAGES } from "./images";
import type { Product } from "./types";

/**
 * Produktquelle für Empfehlung und Kalkulation:
 * Startdaten aus catalog.ts + im Admin angelegte Produkte, darauf die von ROTH gepflegten Werte
 * (Preise, Verfügbarkeit, Priorität, Artikelnummer, Foto).
 */
export async function listProducts(): Promise<Product[]> {
  const [overrides, custom] = await Promise.all([getOverrides(), getCustomProducts()]);
  const base = [...PRODUCT_CATALOG, ...custom.map((p) => ({ ...p, custom: true }))];
  return Promise.all(
    base.map(async (p) => {
      const o = overrides[p.id] ?? {};
      const { imageCredit, ...fields } = o;
      const up = await uploadedProductImage(p.id);
      const image = up
        ? { src: `/produktbild/${p.id}?v=${Math.round(up.mtime).toString(36)}`, credit: imageCredit ?? null }
        : PRODUCT_IMAGES[p.id]
          ? { src: PRODUCT_IMAGES[p.id].src, credit: PRODUCT_IMAGES[p.id].credit }
          : null;
      // eigene Flächenleistung von ROTH ersetzt die abgeleitete Herstellerangabe
      const basis = "areaPerHourM2" in fields ? (fields.areaPerHourM2 != null ? "Angabe ROTH" : null) : p.areaPerHourBasis;
      return { ...p, ...fields, areaPerHourBasis: basis ?? null, image };
    }),
  );
}
