import { describe, expect, it } from "vitest";
import { createGrid, decodeRLE, encodeRLE, gridProjection, MOW, NO_MOW, stampLine, vectorize, fillPolygons } from "@/lib/paint/mask";
import { computeAreas } from "@/lib/geo/area";

const bbox: [number, number, number, number] = [15.28, 48.818, 15.2806, 48.8184];

describe("Malmodus", () => {
  it("RLE hin und zurück", () => {
    const g = createGrid(bbox);
    stampLine(g, [10, 10], [80, 40], 2, MOW);
    stampLine(g, [30, 30], [30, 30], 3, NO_MOW);
    const back = decodeRLE(encodeRLE(g.data), g.data.length);
    expect(back).toEqual(g.data);
  });

  it("gemaltes Rechteck ergibt Mähzone mit richtiger Fläche, Grau wird abgezogen", () => {
    const g = createGrid(bbox);
    const { toLonLat, toGrid } = gridProjection(g);
    // 20 m × 10 m grün
    const c0 = toGrid(toLonLat([20, 20]));
    const rect = (x: number, y: number, wM: number, hM: number) => [[toLonLat([x, y]), toLonLat([x + wM / g.res, y]), toLonLat([x + wM / g.res, y + hM / g.res]), toLonLat([x, y + hM / g.res])]];
    fillPolygons(g, [rect(c0[0], c0[1], 20, 10)], MOW);
    fillPolygons(g, [rect(c0[0] + 20, c0[1] + 10, 4, 4)], NO_MOW); // 4×4 m grau mitten drin
    const v = vectorize(g);
    expect(v.zones).toHaveLength(1);
    expect(v.noMow).toHaveLength(1);
    const a = computeAreas({ parcels: [], zones: [{ id: "z", name: "Z", color: "#0f0", polygon: v.zones[0].polygon }], obstacles: [{ id: "o", kind: "nicht_maehen", polygon: v.noMow[0].polygon, source: "user", confirmed: true }], corridors: [], points: [] });
    expect(a.netMowingM2).toBeGreaterThan(200 - 16 - 8);
    expect(a.netMowingM2).toBeLessThan(200 - 16 + 8);
  });
});
