import "server-only";
import jpeg from "jpeg-js";
import type { LonLat } from "@/lib/geo/projection";
import { basemapProvider } from "./basemap";

/**
 * Liest das basemap.at-Orthofoto (CC BY 4.0) an vielen Punkten aus und liefert die mittlere Farbe. Die Kacheln (Zoom 19, ca. 0,2 m/Pixel in Österreich) werden nur
 * für die Analyse im Speicher gehalten und nicht weitergegeben.
 */
const Z = 19;
const TILE = 256;
const WORLD = TILE * 2 ** Z;

function lonLatToPixel([lon, lat]: LonLat): [number, number] {
  const x = ((lon + 180) / 360) * WORLD;
  const s = Math.sin((lat * Math.PI) / 180);
  const y = (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * WORLD;
  return [x, y];
}

type Tile = { data: Uint8Array } | null;

async function loadTile(tx: number, ty: number): Promise<Tile> {
  const url = basemapProvider.tiles().ortho.replace("{z}", String(Z)).replace("{x}", String(tx)).replace("{y}", String(ty));
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(10_000) });
    if (!res.ok) return null;
    const img = jpeg.decode(new Uint8Array(await res.arrayBuffer()), { useTArray: true, formatAsRGBA: true });
    if (img.width !== TILE || img.height !== TILE) return null;
    return { data: img.data };
  } catch {
    return null;
  }
}

export interface ColorSamples {
  r: Float32Array;
  g: Float32Array;
  b: Float32Array;
}

/**
 * Mittlere Farbe (0–255) je Punkt. Jeder Punkt wird als Mittel über ein Fenster von ±halfWindowM Metern ausgewertet.
 * @returns NaN, wo keine Luftbilddaten vorliegen
 */
export async function sampleColors(points: LonLat[], halfWindowM = 0.4): Promise<ColorSamples> {
  const px = points.map(lonLatToPixel);
  const metersPerPx = points.length ? (40_075_016.686 * Math.cos((points[0][1] * Math.PI) / 180)) / WORLD : 0.2;
  const half = Math.max(1, Math.round(halfWindowM / metersPerPx));

  // benötigte Kacheln
  const need = new Set<string>();
  for (const [x, y] of px) {
    for (const dx of [-half, half]) for (const dy of [-half, half]) need.add(`${Math.floor((x + dx) / TILE)},${Math.floor((y + dy) / TILE)}`);
  }
  if (need.size > 400) throw new Error("Ausschnitt zu groß für die Luftbildanalyse");
  const tiles = new Map<string, Tile>();
  const keys = [...need];
  // in kleinen Gruppen laden, um den Kacheldienst nicht zu überlasten
  for (let i = 0; i < keys.length; i += 8) {
    const part = keys.slice(i, i + 8);
    const res = await Promise.all(part.map((k) => { const [tx, ty] = k.split(",").map(Number); return loadTile(tx, ty); }));
    part.forEach((k, j) => tiles.set(k, res[j]));
  }

  const out: ColorSamples = { r: new Float32Array(points.length).fill(NaN), g: new Float32Array(points.length).fill(NaN), b: new Float32Array(points.length).fill(NaN) };
  for (let i = 0; i < px.length; i++) {
    let R = 0, G = 0, B = 0, n = 0;
    const [cx, cy] = px[i];
    for (let dy = -half; dy <= half; dy += Math.max(1, half)) {
      for (let dx = -half; dx <= half; dx += Math.max(1, half)) {
        const x = Math.floor(cx + dx), y = Math.floor(cy + dy);
        const t = tiles.get(`${Math.floor(x / TILE)},${Math.floor(y / TILE)}`);
        if (!t) continue;
        const o = ((y % TILE) * TILE + (x % TILE)) * 4;
        R += t.data[o]; G += t.data[o + 1]; B += t.data[o + 2]; n++;
      }
    }
    if (n) { out.r[i] = R / n; out.g[i] = G / n; out.b[i] = B / n; }
  }
  return out;
}
