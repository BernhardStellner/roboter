import { describe, expect, test } from "vitest";
import { medianSmooth } from "@/lib/terrain/slope";
import { effectiveSlope, slopeKey } from "@/components/planner/slope-level";
import { EMPTY_STATE, type PlanState } from "@/components/planner/usePlanState";

describe("Steigung", () => {
  test("Median entfernt einzelne Ausreißer, Hang bleibt", () => {
    const w = 5, h = 5;
    const flat = new Float32Array(w * h).fill(5);
    flat[12] = 80; // Mauerkante
    expect(medianSmooth(flat, w, h)[12]).toBe(5);
    const hill = new Float32Array(w * h).fill(30);
    expect(medianSmooth(hill, w, h)[12]).toBe(30);
  });

  test("Einschätzung des Kunden ersetzt die erkannte Steigung", () => {
    const base: PlanState = { ...EMPTY_STATE };
    const key = slopeKey(base);
    const detected = {
      forKey: key,
      terrain: { stats: { sampleCount: 100, meanPercent: 20, p95Percent: 38, maxPlausiblePercent: 50, minElevation: 0, maxElevation: 5, shareByClass: {} }, quality: "hoch", basis: "lawn" },
      edge: { p95Percent: 45, maxPlausiblePercent: 60, sampleCount: 20 },
      steepSpots: [],
      heatmap: null,
    } as unknown as PlanState["slope"];
    const s: PlanState = { ...base, slope: detected };
    expect(effectiveSlope(s)?.p95).toBe(38);
    const c = effectiveSlope({ ...s, slopeOverride: { forKey: key, level: "flat" } })!;
    expect(c.p95).toBe(10);
    expect(c.edgeP95).toBeNull();
    expect(c.corrected?.title).toBe("Eben bis leicht geneigt");
    // Korrektur gilt nicht mehr, wenn sich die Fläche ändert
    expect(effectiveSlope({ ...s, slopeOverride: { forKey: "anders", level: "flat" } })?.p95).toBe(38);
  });
});
