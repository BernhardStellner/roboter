import { describe, expect, it } from "vitest";
import { parseCsv, toCsv } from "@/lib/admin/csv";
import { PRODUCT_CATALOG } from "@/lib/products/catalog";
import { formatMowTime, mowHours } from "@/lib/recommend/mowtime";

describe("CSV-Import", () => {
  const ids = new Set(PRODUCT_CATALOG.map((p) => p.id));
  it("liest die eigene Exportdatei ohne Änderungen wieder ein", () => {
    const { patches, errors } = parseCsv(toCsv(PRODUCT_CATALOG), ids);
    expect(errors).toEqual([]);
    expect(patches).toHaveLength(PRODUCT_CATALOG.length);
    const p = patches.find((x) => x.id === PRODUCT_CATALOG[0].id)!;
    expect(p.priceCents).toBe(PRODUCT_CATALOG[0].priceCents);
  });
  it("versteht Excel-Beträge, ja/nein und meldet unbekannte Zeilen", () => {
    const id = PRODUCT_CATALOG[0].id;
    const csv = `id;uvp_eur;aktiv;maehleistung_m2_h\n${id};"1.299,50";nein;120\nfoo;1;ja;\n`;
    const { patches, errors } = parseCsv(csv, ids);
    expect(patches).toEqual([{ id, priceCents: 129950, active: false, areaPerHourM2: 120 }]);
    expect(errors[0]).toMatch(/foo/);
  });
  it("lehnt ungültige Beträge ab", () => {
    const id = PRODUCT_CATALOG[0].id;
    const { errors } = parseCsv(`id,uvp_eur\n${id},abc\n`, ids);
    expect(errors).toHaveLength(1);
  });
});

describe("Theoretische Mähzeit", () => {
  it("Fläche ÷ Flächenleistung", () => {
    expect(mowHours(500, 100)).toBe(5);
    expect(mowHours(500, null)).toBeNull();
    expect(formatMowTime(3.3)).toBe("ca. 3,5 Std.");
    expect(formatMowTime(0.4)).toBe("ca. 25 Min.");
  });
  it("Husqvarna 320 NERA: 3.300 m² bei 24 h → 138 m²/h", () => {
    expect(PRODUCT_CATALOG.find((p) => p.id === "husqvarna-automower-320-nera")?.areaPerHourM2).toBe(138);
  });
});
