/**
 * Steigungsanalyse auf einem regelmäßigen Höhenraster (DGM, nicht DOM).
 * Gradient nach Horn (3×3-Fenster), Ergebnis in Prozent (100 % = 45°).
 */

export interface ElevationGrid {
  width: number;
  height: number;
  /** Zellgröße in Metern (quadratisch) */
  cellSize: number;
  /** Zeilenweise von Nord nach Süd; NaN = keine Daten */
  values: Float32Array | number[];
}

export const SLOPE_CLASSES = [
  { key: "0-10", min: 0, max: 10, color: "#2e7d32", label: "0–10 %" },
  { key: "10-20", min: 10, max: 20, color: "#8bc34a", label: "10–20 %" },
  { key: "20-30", min: 20, max: 30, color: "#fdd835", label: "20–30 %" },
  { key: "30-40", min: 30, max: 40, color: "#fb8c00", label: "30–40 %" },
  { key: "40+", min: 40, max: Infinity, color: "#e53935", label: "über 40 %" },
] as const;

/** Steigung je Zelle in %, NaN am Rand bzw. bei fehlenden Nachbarn. */
export function slopePercent(grid: ElevationGrid): Float32Array {
  const { width: w, height: h, cellSize: s, values: z } = grid;
  const out = new Float32Array(w * h).fill(NaN);
  for (let r = 1; r < h - 1; r++) {
    for (let c = 1; c < w - 1; c++) {
      const a = z[(r - 1) * w + c - 1], b = z[(r - 1) * w + c], cc = z[(r - 1) * w + c + 1];
      const d = z[r * w + c - 1], f = z[r * w + c + 1];
      const g = z[(r + 1) * w + c - 1], hh = z[(r + 1) * w + c], i = z[(r + 1) * w + c + 1];
      if ([a, b, cc, d, f, g, hh, i].some((v) => !Number.isFinite(v))) continue;
      const dzdx = (cc + 2 * f + i - (a + 2 * d + g)) / (8 * s);
      const dzdy = (g + 2 * hh + i - (a + 2 * b + cc)) / (8 * s);
      out[r * w + c] = Math.hypot(dzdx, dzdy) * 100;
    }
  }
  return out;
}

/**
 * Glättet das Steigungsraster mit einem 3×3-Median: einzelne Ausreißer
 * (Mauerkanten, Stufen, Messfehler im Geländemodell) fallen weg, echte Hänge bleiben.
 */
export function medianSmooth(slopes: Float32Array, w: number, h: number): Float32Array {
  const out = new Float32Array(slopes.length).fill(NaN);
  const buf: number[] = [];
  for (let r = 0; r < h; r++) {
    for (let c = 0; c < w; c++) {
      const v = slopes[r * w + c];
      if (!Number.isFinite(v)) continue;
      buf.length = 0;
      for (let dr = -1; dr <= 1; dr++) {
        const rr = r + dr;
        if (rr < 0 || rr >= h) continue;
        for (let dc = -1; dc <= 1; dc++) {
          const cc = c + dc;
          if (cc < 0 || cc >= w) continue;
          const x = slopes[rr * w + cc];
          if (Number.isFinite(x)) buf.push(x);
        }
      }
      buf.sort((a, b) => a - b);
      out[r * w + c] = buf[buf.length >> 1];
    }
  }
  return out;
}

export interface SlopeStats {
  sampleCount: number;
  meanPercent: number;
  p95Percent: number;
  /** maximale plausible lokale Steigung: 99. Perzentil statt Einzelmaximum (robust gegen Ausreißer) */
  maxPlausiblePercent: number;
  minElevation: number;
  maxElevation: number;
  shareByClass: Record<string, number>;
}

function percentile(sorted: number[], p: number): number {
  if (!sorted.length) return NaN;
  const idx = (sorted.length - 1) * p;
  const lo = Math.floor(idx), hi = Math.ceil(idx);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo);
}

/** @param mask optional: 1 = Zelle gehört zur betrachteten Zone */
export function slopeStats(grid: ElevationGrid, slopes: Float32Array, mask?: Uint8Array): SlopeStats {
  const vals: number[] = [];
  let minE = Infinity, maxE = -Infinity;
  for (let k = 0; k < slopes.length; k++) {
    if (mask && !mask[k]) continue;
    const e = grid.values[k];
    if (Number.isFinite(e)) {
      if (e < minE) minE = e;
      if (e > maxE) maxE = e;
    }
    if (Number.isFinite(slopes[k])) vals.push(slopes[k]);
  }
  vals.sort((x, y) => x - y);
  const shareByClass: Record<string, number> = {};
  for (const cl of SLOPE_CLASSES) shareByClass[cl.key] = 0;
  for (const v of vals) {
    const cl = SLOPE_CLASSES.find((c) => v >= c.min && v < c.max)!;
    shareByClass[cl.key] += 1 / vals.length;
  }
  return {
    sampleCount: vals.length,
    meanPercent: vals.length ? vals.reduce((s, v) => s + v, 0) / vals.length : NaN,
    p95Percent: percentile(vals, 0.95),
    maxPlausiblePercent: percentile(vals, 0.99),
    minElevation: minE,
    maxElevation: maxE,
    shareByClass,
  };
}

export type DataQuality = "hoch" | "eingeschraenkt" | "unzureichend";

/** Datenqualität nach Rasterauflösung und Anzahl gültiger Zellen in der Zone. */
export function assessQuality(cellSizeM: number, validCells: number): DataQuality {
  if (cellSizeM <= 1 && validCells >= 50) return "hoch";
  if (cellSizeM <= 10 && validCells >= 9) return "eingeschraenkt";
  return "unzureichend";
}
