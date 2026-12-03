import { describe, expect, it } from "vitest";
import { PRODUCT_CATALOG } from "@/lib/products/catalog";
import type { Product } from "@/lib/products/types";
import { evaluate, recommend, reservePercent, type RecommendInput } from "@/lib/recommend/engine";

const base: RecommendInput = {
  netMowingM2: 500,
  zoneCount: 1,
  slopeP95: 8,
  slopeMax: 12,
  edgeSlopeP95: 8,
  obstacleCount: 2,
  treeCount: 0,
  manufacturers: [],
  wirePreference: "any",
};

const prod = (o: Partial<Product>): Product => ({
  id: o.id ?? "x",
  manufacturer: "Test",
  model: "T",
  articleNumber: null,
  navigation: ["wire"],
  maxAreaM2: 1000,
  maxSlopePercent: 35,
  maxEdgeSlopePercent: null,
  cutWidthCm: 22,
  cutHeightMm: [20, 60],
  noiseDb: 60,
  multiZone: true,
  obstacleDetection: null,
  needsReferenceStation: null,
  sources: [],
  status: "unverified",
  active: true,
  salesPriority: 0,
  salesMode: "normal",
  priceCents: null,
  installationCents: null,
  ...o,
});

describe("Empfehlung", () => {
  it("Katalog: alle Modelle mit Quelle, Preise nur als AT-UVP mit AT-Quelle", () => {
    expect(PRODUCT_CATALOG.length).toBeGreaterThan(20);
    for (const p of PRODUCT_CATALOG) {
      expect(p.sources.length).toBeGreaterThan(0);
      expect(p.status).toBe("unverified");
      if (p.priceCents != null) {
        expect(Number.isInteger(p.priceCents) && p.priceCents > 0).toBe(true);
        expect(p.sources.some((s) => s.market === "AT")).toBe(true);
      }
    }
    expect(PRODUCT_CATALOG.filter((p) => p.priceCents != null).length).toBeGreaterThan(25);
    expect(new Set(PRODUCT_CATALOG.map((p) => p.id)).size).toBe(PRODUCT_CATALOG.length);
  });

  it("Reserve wächst mit Zonen und Hindernissen", () => {
    expect(reservePercent({ zoneCount: 1, obstacleCount: 0 })).toBe(25);
    expect(reservePercent({ zoneCount: 3, obstacleCount: 10 })).toBe(45);
  });

  it("Verkaufspriorität hebt technischen Ausschluss nie auf", () => {
    const tooSmall = prod({ id: "small", maxAreaM2: 400, salesPriority: 100, salesMode: "preferred" });
    const ok = prod({ id: "ok", maxAreaM2: 1000 });
    const r = recommend([tooSmall, ok], base);
    expect(r.primary?.product.id).toBe("ok");
    expect(r.excluded.map((e) => e.product.id)).toContain("small");
  });

  it("Verkaufspriorität entscheidet zwischen gleich geeigneten Modellen", () => {
    const a = prod({ id: "a" });
    const b = prod({ id: "b", salesPriority: 10 });
    expect(recommend([a, b], base).primary?.product.id).toBe("b");
  });

  it("zu steil → ausgeschlossen, einzelne steile Stellen → Einschränkung", () => {
    const p = prod({ maxSlopePercent: 30 });
    expect(evaluate(p, { ...base, slopeP95: 35, slopeMax: 40 }).stage).toBe("D");
    expect(evaluate(p, { ...base, slopeP95: 25, slopeMax: 33 }).stage).toBe("C");
  });

  it("knappe Kapazität → Einschränkung", () => {
    expect(evaluate(prod({ maxAreaM2: 520 }), base).stage).toBe("C");
  });

  it("unbekannte Steigfähigkeit → nie Stufe A", () => {
    const r = recommend([prod({ maxSlopePercent: null })], base);
    expect(r.primary).toBeNull();
    expect(r.restricted).toHaveLength(1);
    expect(r.risk).toBe("yellow");
  });

  it("Wunsch kabellos wird bevorzugt, sonst Hinweis", () => {
    const wire = prod({ id: "wire", salesPriority: 10 });
    const rtk = prod({ id: "rtk", navigation: ["rtk"] });
    expect(recommend([wire, rtk], { ...base, wirePreference: "wireless" }).primary?.product.id).toBe("rtk");
    const r = recommend([wire], { ...base, wirePreference: "wireless" });
    expect(r.primary?.product.id).toBe("wire");
    expect(r.wishNotMet).toBe(true);
  });

  it("nicht verfügbare Modelle werden nicht angeboten", () => {
    const r = recommend([prod({ salesMode: "unavailable" })], base);
    expect(r.primary).toBeNull();
    expect(r.excluded).toHaveLength(0);
    expect(r.risk).toBe("red");
  });

  it("viele Bäume bei reiner Satellitennavigation → Hinweis", () => {
    expect(evaluate(prod({ navigation: ["rtk"] }), { ...base, treeCount: 8 }).warnings.join()).toMatch(/Bäume/);
  });

  it("realer Katalog: 500 m² flach findet Empfehlung, 30.000 m² nicht", () => {
    expect(recommend(PRODUCT_CATALOG, base).primary).not.toBeNull();
    expect(recommend(PRODUCT_CATALOG, { ...base, netMowingM2: 30_000 }).primary).toBeNull();
  });

  it("Herstellerwunsch wird berücksichtigt", () => {
    const r = recommend(PRODUCT_CATALOG, { ...base, netMowingM2: 1500, slopeP95: 20, slopeMax: 28, manufacturers: ["Kress"] });
    expect(r.primary?.product.manufacturer).toBe("Kress");
  });
});

describe("Wünsche als Filter", () => {
  it("mit Kabel: keine reinen kabellosen Modelle in Empfehlung und Alternativen", () => {
    const r = recommend(PRODUCT_CATALOG, { netMowingM2: 400, zoneCount: 1, slopeP95: 10, slopeMax: 15, edgeSlopeP95: 10, obstacleCount: 2, treeCount: 0, manufacturers: [], wirePreference: "wire" });
    for (const e of [r.primary!, ...r.alternatives, ...r.restricted]) expect(e.product.navigation).toContain("wire");
  });
  it("kabellos: keine Kabelmodelle", () => {
    const r = recommend(PRODUCT_CATALOG, { netMowingM2: 400, zoneCount: 1, slopeP95: 10, slopeMax: 15, edgeSlopeP95: 10, obstacleCount: 2, treeCount: 0, manufacturers: [], wirePreference: "wireless" });
    for (const e of [r.primary!, ...r.alternatives]) expect(e.product.navigation.some((n) => n !== "wire")).toBe(true);
  });
});

import { RECOMMEND_RULES as RR, reservePercent as rp } from "@/lib/recommend/engine";
import { describe as dd, expect as ee, test as tt } from "vitest";
dd("Reserve je Marke", () => {
  tt("Markenwert ersetzt die allgemeine Reserve", () => {
    const r = { ...RR, reserveByBrand: { Kress: 40, Gardena: 10 } };
    ee(rp({ zoneCount: 1, obstacleCount: 0 }, r, "Kress")).toBe(40);
    ee(rp({ zoneCount: 2, obstacleCount: 0 }, r, "Gardena")).toBe(15);
    ee(rp({ zoneCount: 1, obstacleCount: 0 }, r, "Husqvarna")).toBe(25);
  });
});

import { PRODUCT_CATALOG as PC } from "@/lib/products/catalog";
import { recommend as rec2, RECOMMEND_RULES as RR2 } from "@/lib/recommend/engine";
dd("Priorität und Allrad", () => {
  const flat = { netMowingM2: 400, zoneCount: 1, slopeP95: 10, slopeMax: 15, edgeSlopeP95: 10, obstacleCount: 2, treeCount: 0, manufacturers: [], wirePreference: "any" as const };
  tt("ebener Garten: kein Allrad-/Steilhangmodell an erster Stelle", () => {
    const r = rec2(PC, flat, RR2);
    ee(r.primary).not.toBeNull();
    ee(r.primary!.product.maxSlopePercent!).toBeLessThan(60);
  });
  tt("steiler Garten: Allrad-Modell wird empfohlen", () => {
    const r = rec2(PC, { ...flat, slopeP95: 55, slopeMax: 60 }, RR2);
    ee(r.primary!.product.maxSlopePercent!).toBeGreaterThanOrEqual(55);
  });
  tt("Top-Priorität gewinnt unter passenden Modellen", () => {
    const target = PC.find((p) => p.id === "gardena-smart-sileno-free-600-m")!;
    const ps = PC.map((p) => (p.id === target.id ? { ...p, salesPriority: 30 } : p));
    ee(rec2(ps, flat, RR2).primary!.product.id).toBe(target.id);
  });
  tt("Nur wenn nötig: kommt nicht zuerst", () => {
    const first = rec2(PC, flat, RR2).primary!.product.id;
    const ps = PC.map((p) => (p.id === first ? { ...p, salesPriority: 1 } : p));
    ee(rec2(ps, flat, RR2).primary!.product.id).not.toBe(first);
  });
});
