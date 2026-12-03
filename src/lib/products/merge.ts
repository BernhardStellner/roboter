import type { ProductData } from "@/lib/admin/types";
import { PRODUCT_CATALOG } from "./catalog";
import { PRODUCT_IMAGES } from "./images";
import type { Product } from "./types";

/**
 * Startdaten aus catalog.ts + im Admin angelegte Produkte, darauf die von ROTH gepflegten Werte
 * (Preise, Verfügbarkeit, Priorität, Artikelnummer, Steigung, Mähleistung, Foto).
 */
/** Im Admin gelöschte Modelle (zum Wiederherstellen) */
export function deletedProducts(data: ProductData): { id: string; name: string }[] {
  return PRODUCT_CATALOG.filter((p) => data.overrides[p.id]?.deleted).map((p) => ({ id: p.id, name: `${p.manufacturer} ${p.model}` }));
}

export function mergeProducts(data: ProductData): Product[] {
  const base = [...PRODUCT_CATALOG, ...data.custom.map((p) => ({ ...p, custom: true }))];
  return base.filter((p) => !data.overrides[p.id]?.deleted).map((p) => {
    const o = data.overrides[p.id] ?? {};
    const { image: uploaded, imageCredit, deleted: _deleted, ...fields } = o; // eslint-disable-line @typescript-eslint/no-unused-vars
    const image =
      typeof uploaded === "string" && uploaded.startsWith("/daten/")
        ? { src: uploaded, credit: imageCredit ?? null }
        : PRODUCT_IMAGES[p.id]
          ? { src: PRODUCT_IMAGES[p.id].src, credit: PRODUCT_IMAGES[p.id].credit }
          : null;
    // eigene Flächenleistung von ROTH ersetzt die abgeleitete Herstellerangabe
    const basis = "areaPerHourM2" in fields ? (fields.areaPerHourM2 != null ? "Angabe ROTH" : null) : p.areaPerHourBasis;
    return { ...p, ...fields, areaPerHourBasis: basis ?? null, image };
  });
}
