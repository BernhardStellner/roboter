import { describe, expect, it } from "vitest";
import { computeAreas, validatePolygon } from "@/lib/geo/area";
import { polygonDims, resizePolygon, rotatePolygon } from "@/lib/geo/edit";
import { LocalProjection, type LonLat } from "@/lib/geo/projection";
import type { GardenPlan, PolygonCoords } from "@/lib/geo/types";
import { calculateTravelCost, DEFAULT_TRAVEL_CONFIG } from "@/lib/pricing/travel";
import { buildEstimate, vatSplit } from "@/lib/pricing/estimate";
import { slopePercent, slopeStats } from "@/lib/terrain/slope";

// Testdaten: synthetische Rechtecke im Waldviertel (keine echten Kundengrundstücke)
const ORIGIN: LonLat = [15.2771, 48.8179];
const proj = new LocalProjection(ORIGIN);
function rect(x0: number, y0: number, w: number, h: number): PolygonCoords {
  return [[proj.toLonLat([x0, y0]), proj.toLonLat([x0 + w, y0]), proj.toLonLat([x0 + w, y0 + h]), proj.toLonLat([x0, y0 + h])]];
}
const empty: GardenPlan = { parcels: [], zones: [], obstacles: [], corridors: [], points: [] };

describe("Flächenberechnung", () => {
  it("Szenario 1: einfacher rechteckiger Garten 400 m²", () => {
    const r = computeAreas({ ...empty, zones: [{ id: "z1", name: "Hauptrasen", color: "#0a0", polygon: rect(0, 0, 20, 20) }] });
    expect(r.netMowingM2).toBeCloseTo(400, 1);
    expect(r.perimeterM).toBeCloseTo(80, 1);
  });

  it("Szenario 2: 800 m² mit Haus als Ausschlussfläche", () => {
    const r = computeAreas({
      ...empty,
      zones: [{ id: "z1", name: "Garten", color: "#0a0", polygon: rect(0, 0, 40, 20) }],
      obstacles: [{ id: "h", kind: "haus", polygon: rect(5, 5, 10, 10), source: "user", confirmed: true }],
    });
    expect(r.grossMowingM2).toBeCloseTo(800, 1);
    expect(r.netMowingM2).toBeCloseTo(700, 1);
    expect(r.obstacleWithinZonesM2).toBeCloseTo(100, 1);
    expect(r.perimeterM).toBeCloseTo(120 + 40, 1); // Außenrand + Inselrand
  });

  it("überlappende Zonen werden nicht doppelt gezählt", () => {
    const r = computeAreas({
      ...empty,
      zones: [
        { id: "a", name: "A", color: "#0a0", polygon: rect(0, 0, 20, 20) },
        { id: "b", name: "B", color: "#0b0", polygon: rect(10, 0, 20, 20) },
      ],
    });
    expect(r.netMowingM2).toBeCloseTo(600, 1);
    expect(r.zones[0].netM2 + r.zones[1].netM2).toBeCloseTo(600, 1);
    expect(r.warnings.some((w) => w.includes("überlappt"))).toBe(true);
  });

  it("überlappende Hindernisse werden nur einmal abgezogen", () => {
    const r = computeAreas({
      ...empty,
      zones: [{ id: "z", name: "Z", color: "#0a0", polygon: rect(0, 0, 30, 30) }],
      obstacles: [
        { id: "o1", kind: "terrasse", polygon: rect(0, 0, 10, 10), source: "user", confirmed: true },
        { id: "o2", kind: "haus", polygon: rect(5, 5, 10, 10), source: "user", confirmed: true },
      ],
    });
    expect(r.netMowingM2).toBeCloseTo(900 - 175, 1);
  });

  it("Hindernis außerhalb der Zone zieht nichts ab", () => {
    const r = computeAreas({
      ...empty,
      zones: [{ id: "z", name: "Z", color: "#0a0", polygon: rect(0, 0, 10, 10) }],
      obstacles: [{ id: "o", kind: "pool", polygon: rect(50, 50, 5, 5), source: "user", confirmed: true }],
    });
    expect(r.netMowingM2).toBeCloseTo(100, 1);
  });

  it("unbestätigte Vorschläge werden nicht abgezogen, aber gemeldet", () => {
    const r = computeAreas({
      ...empty,
      zones: [{ id: "z", name: "Z", color: "#0a0", polygon: rect(0, 0, 10, 10) }],
      obstacles: [{ id: "o", kind: "haus", polygon: rect(0, 0, 5, 5), source: "suggestion_cadastre", confirmed: false }],
    });
    expect(r.netMowingM2).toBeCloseTo(100, 1);
    expect(r.warnings.join(" ")).toContain("nicht bestätigt");
  });

  it("Szenario 4: zwei getrennte Zonen", () => {
    const r = computeAreas({
      ...empty,
      zones: [
        { id: "v", name: "Vorgarten", color: "#0a0", polygon: rect(0, 0, 10, 10) },
        { id: "h", name: "Hinterhof", color: "#0b0", polygon: rect(30, 0, 15, 10) },
      ],
      corridors: [{ id: "c", line: [proj.toLonLat([10, 5]), proj.toLonLat([30, 5])] }],
    });
    expect(r.netMowingM2).toBeCloseTo(250, 1);
    expect(r.corridorLengthM).toBeCloseTo(20, 1);
  });

  it("Grundstücksfläche wird geodätisch korrekt berechnet", () => {
    const r = computeAreas({ ...empty, parcels: [{ id: "p", label: "Testparzelle", polygon: rect(-50, -50, 100, 60) }] });
    expect(r.parcelM2).toBeCloseTo(6000, 0);
  });

  it("erkennt selbstüberschneidende Polygone", () => {
    const bow: PolygonCoords = [[proj.toLonLat([0, 0]), proj.toLonLat([10, 10]), proj.toLonLat([10, 0]), proj.toLonLat([0, 10])]];
    expect(validatePolygon(bow).length).toBeGreaterThan(0);
    expect(validatePolygon(rect(0, 0, 10, 10))).toEqual([]);
  });
});

describe("Anfahrtskosten", () => {
  it("Beispiel aus der Vorgabe: 28 km → 33,60 EUR", () => {
    const r = calculateTravelCost(28_000);
    expect(r).toMatchObject({ status: "calculated", totalKm: 56, amountCents: 3360 });
  });
  it("Routing-Ausfall: keine erfundenen Kilometer", () => {
    expect(calculateTravelCost(null)).toEqual({ status: "pending", reason: "routing_unavailable" });
  });
  it("Mindestpauschale, Einsatzgebiet und Gratis-Aktion", () => {
    expect(calculateTravelCost(2_000, { ...DEFAULT_TRAVEL_CONFIG, minimumCents: 1500 })).toMatchObject({ amountCents: 1500, appliedMinimum: true });
    expect(calculateTravelCost(90_000, { ...DEFAULT_TRAVEL_CONFIG, maxOneWayKm: 80 }).status).toBe("outside_area");
    expect(calculateTravelCost(28_000, { ...DEFAULT_TRAVEL_CONFIG, freeTravel: true })).toMatchObject({ amountCents: 0, free: true });
  });
  it("Kilometer-Aufrundung", () => {
    expect(calculateTravelCost(27_310, { ...DEFAULT_TRAVEL_CONFIG, kmRounding: "ceil_1" })).toMatchObject({ oneWayKm: 28, amountCents: 3360 });
  });
});

describe("Kostenschätzung", () => {
  it("Beispielrechnung aus der Vorgabe (Veranschaulichung)", () => {
    const e = buildEstimate({ listPriceCents: 179900, installationCents: 24900, requiredAccessories: [], optionalAccessories: [], travel: calculateTravelCost(28_000) });
    expect(e.totalCents).toBe(208160);
    expect(e.complete).toBe(true);
  });
  it("offene Anfahrt macht Schätzung unvollständig", () => {
    const e = buildEstimate({ listPriceCents: 100000, installationCents: 0, requiredAccessories: [], optionalAccessories: [], travel: calculateTravelCost(null) });
    expect(e.complete).toBe(false);
    expect(e.lines.find((l) => l.key === "travel")?.amountCents).toBeNull();
  });
  it("Aktionspreis wird nur verwendet, wenn günstiger", () => {
    const e = buildEstimate({ listPriceCents: 100000, promoPriceCents: 90000, installationCents: 0, requiredAccessories: [], optionalAccessories: [], travel: calculateTravelCost(0) });
    expect(e.lines[0].amountCents).toBe(90000);
  });
  it("USt-Aufteilung 20 %", () => {
    expect(vatSplit(12000)).toEqual({ netCents: 10000, vatCents: 2000 });
  });
});

describe("Steigung", () => {
  it("geneigte Ebene mit 25 % Gefälle", () => {
    const w = 10, h = 10, s = 1;
    const values = new Float32Array(w * h);
    for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) values[r * w + c] = 0.25 * c;
    const grid = { width: w, height: h, cellSize: s, values };
    const sl = slopePercent(grid);
    const st = slopeStats(grid, sl);
    expect(st.meanPercent).toBeCloseTo(25, 3);
    expect(st.shareByClass["20-30"]).toBeCloseTo(1, 5);
  });
});

describe("Objekte drehen und skalieren", () => {
  const proj = new LocalProjection([15.28, 48.82]);
  const rect = [[proj.toLonLat([0, 0]), proj.toLonLat([10, 0]), proj.toLonLat([10, 4]), proj.toLonLat([0, 4])]];
  it("Maße eines Rechtecks", () => {
    const d = polygonDims(rect);
    expect(d.lengthM).toBeCloseTo(10, 1);
    expect(d.widthM).toBeCloseTo(4, 1);
  });
  it("Drehen ändert Maße und Fläche nicht", () => {
    const r = rotatePolygon(rect, 37);
    const d = polygonDims(r);
    expect(d.lengthM).toBeCloseTo(10, 1);
    expect(d.widthM).toBeCloseTo(4, 1);
    expect(computeAreas({ parcels: [], zones: [{ id: "z", name: "z", color: "#000", polygon: r }], obstacles: [], corridors: [], points: [] }).netMowingM2).toBeCloseTo(40, 0);
  });
  it("Maße setzen auf gedrehtem Rechteck", () => {
    const r = resizePolygon(rotatePolygon(rect, 20), 6, 3);
    const d = polygonDims(r);
    expect(d.lengthM).toBeCloseTo(6, 1);
    expect(d.widthM).toBeCloseTo(3, 1);
  });
});
