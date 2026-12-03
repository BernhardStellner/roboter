import { components, outline, rasterizePolygons, simplifyRing, type Pt } from "@/lib/detect/raster";
import { LocalProjection, type LonLat, type XY } from "@/lib/geo/projection";
import type { PolygonCoords } from "@/lib/geo/types";

/**
 * Malraster für die einfache Flächenplanung: Der Kunde malt mit einem Stift Grün (mähen) und Grau (nicht mähen).
 * Das Raster liegt nordausgerichtet in einer lokalen metrischen Projektion; Zelle (c, r) deckt
 * x ∈ [minX + c·res, minX + (c+1)·res], y ∈ [maxY − (r+1)·res, maxY − r·res] ab.
 */
export const NONE = 0;
export const MOW = 1;
export const NO_MOW = 2;

export interface PaintGridMeta {
  /** Ursprung der lokalen Projektion */
  origin: LonLat;
  minX: number;
  maxY: number;
  /** Zellgröße in m */
  res: number;
  w: number;
  h: number;
}

export interface PaintGrid extends PaintGridMeta {
  data: Uint8Array;
}

/** Raster über eine Bounding-Box (lon/lat) mit Rand; höchstens maxCells Zellen je Seite */
export function createGrid(bbox: [number, number, number, number], marginM = 8, maxCells = 1000, minRes = 0.25): PaintGrid {
  const origin: LonLat = [(bbox[0] + bbox[2]) / 2, (bbox[1] + bbox[3]) / 2];
  const proj = new LocalProjection(origin);
  const corners = [proj.toMetric([bbox[0], bbox[1]]), proj.toMetric([bbox[2], bbox[3]]), proj.toMetric([bbox[0], bbox[3]]), proj.toMetric([bbox[2], bbox[1]])];
  const minX = Math.min(...corners.map((c) => c[0])) - marginM;
  const maxX = Math.max(...corners.map((c) => c[0])) + marginM;
  const minY = Math.min(...corners.map((c) => c[1])) - marginM;
  const maxY = Math.max(...corners.map((c) => c[1])) + marginM;
  const res = Math.max(minRes, Math.max(maxX - minX, maxY - minY) / maxCells);
  const w = Math.ceil((maxX - minX) / res);
  const h = Math.ceil((maxY - minY) / res);
  return { origin, minX, maxY, res, w, h, data: new Uint8Array(w * h) };
}

export function gridProjection(g: PaintGridMeta) {
  const proj = new LocalProjection(g.origin);
  return {
    proj,
    /** lon/lat → Rasterkoordinate (Spalte, Zeile) als Fließkommazahl */
    toGrid: (p: LonLat): Pt => {
      const [x, y] = proj.toMetric(p);
      return [(x - g.minX) / g.res, (g.maxY - y) / g.res];
    },
    toLonLat: ([c, r]: Pt): LonLat => proj.toLonLat([g.minX + c * g.res, g.maxY - r * g.res]),
  };
}

/** Eckpunkte des Rasters für eine Bildquelle (oben links, oben rechts, unten rechts, unten links) */
export function gridCorners(g: PaintGridMeta): [LonLat, LonLat, LonLat, LonLat] {
  const { toLonLat } = gridProjection(g);
  return [toLonLat([0, 0]), toLonLat([g.w, 0]), toLonLat([g.w, g.h]), toLonLat([0, g.h])];
}

/**
 * Malt eine Linie mit runder Spitze (Radius in m) von a nach b (Rasterkoordinaten).
 * @returns betroffener Bereich [c0, r0, c1, r1] oder null
 */
export function stampLine(g: PaintGrid, a: Pt, b: Pt, radiusM: number, value: number): [number, number, number, number] | null {
  const rc = Math.max(0.5, radiusM / g.res);
  const c0 = Math.max(0, Math.floor(Math.min(a[0], b[0]) - rc)), c1 = Math.min(g.w - 1, Math.ceil(Math.max(a[0], b[0]) + rc));
  const r0 = Math.max(0, Math.floor(Math.min(a[1], b[1]) - rc)), r1 = Math.min(g.h - 1, Math.ceil(Math.max(a[1], b[1]) + rc));
  if (c0 > c1 || r0 > r1) return null;
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const len2 = dx * dx + dy * dy;
  const rc2 = rc * rc;
  for (let r = r0; r <= r1; r++) {
    for (let c = c0; c <= c1; c++) {
      const px = c + 0.5 - a[0], py = r + 0.5 - a[1];
      const t = len2 ? Math.max(0, Math.min(1, (px * dx + py * dy) / len2)) : 0;
      const qx = px - t * dx, qy = py - t * dy;
      if (qx * qx + qy * qy <= rc2) g.data[r * g.w + c] = value;
    }
  }
  return [c0, r0, c1, r1];
}

/** Polygone (lon/lat) mit einem Wert füllen */
export function fillPolygons(g: PaintGrid, polys: PolygonCoords[], value: number) {
  if (!polys.length) return;
  const { toGrid } = gridProjection(g);
  const m = rasterizePolygons(polys.map((p) => p.map((ring) => ring.map(toGrid))), g.w, g.h);
  for (let i = 0; i < m.length; i++) if (m[i]) g.data[i] = value;
}

/**
 * Raster → Flächen. Jede zusammenhängende grüne Fläche wird eine Mähzone (Außenumriss),
 * jede graue Fläche ein Hindernis. Graues innerhalb von Grün wird so von der Mähfläche abgezogen.
 */
export function vectorize(g: PaintGrid, minAreaM2 = 1): { zones: { polygon: PolygonCoords; areaM2: number }[]; noMow: { polygon: PolygonCoords; areaM2: number }[] } {
  const { toLonLat } = gridProjection(g);
  const cellM2 = g.res * g.res;
  const out = (value: number) => {
    const mask = new Uint8Array(g.w * g.h);
    for (let i = 0; i < mask.length; i++) mask[i] = g.data[i] === value ? 1 : 0;
    const res: { polygon: PolygonCoords; areaM2: number }[] = [];
    for (const comp of components(mask, g.w, g.h).comps) {
      const area = comp.cells.length * cellM2;
      if (area < minAreaM2) continue;
      const ring = simplifyRing(outline(comp.cells, g.w), Math.max(0.5, 0.15 / g.res));
      if (ring.length < 3) continue;
      res.push({ polygon: [ring.map(toLonLat)], areaM2: area });
    }
    return res.sort((a, b) => b.areaM2 - a.areaM2);
  };
  return { zones: out(MOW), noMow: out(NO_MOW) };
}

export function countCells(g: PaintGrid, value: number): number {
  let n = 0;
  for (let i = 0; i < g.data.length; i++) if (g.data[i] === value) n++;
  return n;
}

/** Lauflängenkodierung für die Speicherung im Browser (Werte 0–2, Längen als Varint) */
export function encodeRLE(data: Uint8Array): string {
  const bytes: number[] = [];
  let i = 0;
  while (i < data.length) {
    const v = data[i];
    let n = 1;
    while (i + n < data.length && data[i + n] === v) n++;
    bytes.push(v);
    let len = n;
    do {
      let b = len & 0x7f;
      len >>>= 7;
      if (len) b |= 0x80;
      bytes.push(b);
    } while (len);
    i += n;
  }
  let s = "";
  for (let k = 0; k < bytes.length; k += 0x8000) s += String.fromCharCode(...bytes.slice(k, k + 0x8000));
  return btoa(s);
}

export function decodeRLE(b64: string, size: number): Uint8Array {
  const s = atob(b64);
  const out = new Uint8Array(size);
  let i = 0, o = 0;
  while (i < s.length && o < size) {
    const v = s.charCodeAt(i++);
    let len = 0, shift = 0, b: number;
    do {
      b = s.charCodeAt(i++);
      len |= (b & 0x7f) << shift;
      shift += 7;
    } while (b & 0x80);
    out.fill(v, o, Math.min(size, o + len));
    o += len;
  }
  return out;
}

/** Meter je Bildschirmpixel bei Zoomstufe z (512er-Kacheln wie MapLibre) */
export function metersPerPixel(lat: number, zoom: number): number {
  return (40_075_016.686 * Math.cos((lat * Math.PI) / 180)) / (512 * 2 ** zoom);
}

export type { XY };
