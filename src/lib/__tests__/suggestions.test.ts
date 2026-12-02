import { describe, expect, it } from "vitest";
import { LocalProjection, type LonLat } from "@/lib/geo/projection";
import { buildSuggestions } from "@/lib/geo/suggestions";

const proj = new LocalProjection([15.28, 48.82]);
const rect = (x0: number, y0: number, x1: number, y1: number): LonLat[][] => [
  [proj.toLonLat([x0, y0]), proj.toLonLat([x1, y0]), proj.toLonLat([x1, y1]), proj.toLonLat([x0, y1])],
];

describe("Vorschläge aus Katasternutzung", () => {
  const parcel = rect(0, 0, 40, 30); // 1200 m²

  it("Gebäude wird Hindernis, Garten wird auf das Grundstück zugeschnitten", () => {
    const s = buildSuggestions([parcel], [
      { id: "b", ns: 41, label: "Gebäude", polygon: rect(5, 5, 15, 15) },
      { id: "g", ns: 52, label: "Gärten", polygon: rect(-10, -10, 60, 40) }, // ragt über das Grundstück hinaus
      { id: "n", ns: 41, label: "Gebäude", polygon: rect(100, 100, 110, 110) }, // Nachbar, außerhalb
    ]);
    const house = s.find((x) => x.type === "obstacle");
    const zone = s.find((x) => x.type === "zone");
    expect(s).toHaveLength(2);
    expect(house?.kind).toBe("haus");
    expect(house?.areaM2).toBeCloseTo(100, 0);
    expect(zone?.areaM2).toBeCloseTo(1200, 0);
    expect(s.every((x) => x.status === "open")).toBe(true);
  });

  it("ohne Garten im Kataster: Grundstück abzüglich Gebäude und befestigter Flächen", () => {
    const s = buildSuggestions([parcel], [
      { id: "b", ns: 41, label: "Gebäude", polygon: rect(5, 5, 15, 15) },
      { id: "p", ns: 83, label: "Gebäudenebenflächen", polygon: rect(15, 5, 25, 15) },
    ]);
    const zone = s.find((x) => x.type === "zone");
    // Innenliegende Gebäude werden nicht als Loch ausgeschnitten, sondern als Hindernis abgezogen
    expect(zone?.areaM2).toBeCloseTo(1200, 0);
    expect(s.every((x) => x.polygon.length === 1)).toBe(true);
    expect(s.filter((x) => x.type === "obstacle").map((x) => x.kind).sort()).toEqual(["haus", "nicht_maehen"]);
  });

  it("am Rand liegende Gebäude werden aus der Zone herausgeschnitten", () => {
    const s = buildSuggestions([parcel], [{ id: "b", ns: 41, label: "Gebäude", polygon: rect(-5, -5, 10, 10) }]);
    expect(s.find((x) => x.type === "zone")?.areaM2).toBeCloseTo(1100, 0);
  });

  it("ohne Grundstück keine Vorschläge", () => {
    expect(buildSuggestions([], [{ id: "b", ns: 41, label: "Gebäude", polygon: rect(0, 0, 5, 5) }])).toEqual([]);
  });
});
