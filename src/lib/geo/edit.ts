import { LocalProjection, centerOf, type LonLat } from "./projection";
import type { GardenPlan, PolygonCoords } from "./types";

/** Schließt Ringe nicht doppelt: entfernt einen wiederholten Schlusspunkt. */
export function openRing(ring: LonLat[]): LonLat[] {
  if (ring.length > 1) {
    const a = ring[0], b = ring[ring.length - 1];
    if (a[0] === b[0] && a[1] === b[1]) return ring.slice(0, -1);
  }
  return ring;
}

export function closeRing(ring: LonLat[]): LonLat[] {
  const r = openRing(ring);
  return r.length ? [...r, r[0]] : r;
}

/** Verschiebt ein Polygon um dx/dy Meter (für "Kopieren": versetzt neben das Original). */
export function offsetPolygon(poly: PolygonCoords, dxM: number, dyM: number): PolygonCoords {
  const proj = new LocalProjection(centerOf(poly[0]));
  return poly.map((ring) => ring.map((p) => {
    const [x, y] = proj.toMetric(p);
    return proj.toLonLat([x + dxM, y + dyM]);
  }));
}

export function offsetPoint(p: LonLat, dxM: number, dyM: number): LonLat {
  const proj = new LocalProjection(p);
  return proj.toLonLat([dxM, dyM]);
}

/** Länge einer Linie in Metern */
export function lineLengthM(line: LonLat[]): number {
  if (line.length < 2) return 0;
  const proj = new LocalProjection(centerOf(line));
  let l = 0;
  for (let i = 1; i < line.length; i++) {
    const a = proj.toMetric(line[i - 1]);
    const b = proj.toMetric(line[i]);
    l += Math.hypot(b[0] - a[0], b[1] - a[1]);
  }
  return l;
}

/** Entfernt ein Objekt beliebigen Typs anhand seiner ID aus dem Plan. */
export function removeById(plan: GardenPlan, id: string): GardenPlan {
  return {
    ...plan,
    parcels: plan.parcels.filter((o) => o.id !== id),
    zones: plan.zones.filter((o) => o.id !== id),
    obstacles: plan.obstacles.filter((o) => o.id !== id),
    corridors: plan.corridors.filter((o) => o.id !== id),
    points: plan.points.filter((o) => o.id !== id),
  };
}

export function newId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36);
}

/** Schwerpunkt (Mittel der Außenring-Ecken) und lokale Projektion eines Polygons */
function frame(poly: PolygonCoords) {
  const ring = openRing(poly[0]);
  const proj = new LocalProjection(centerOf(ring));
  const pts = ring.map((p) => proj.toMetric(p));
  const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length;
  const cy = pts.reduce((s, p) => s + p[1], 0) / pts.length;
  return { proj, cx, cy };
}

/** Dreht ein Polygon um seinen Mittelpunkt (Grad, gegen den Uhrzeigersinn positiv). */
export function rotatePolygon(poly: PolygonCoords, deg: number): PolygonCoords {
  const { proj, cx, cy } = frame(poly);
  const a = (deg * Math.PI) / 180, cos = Math.cos(a), sin = Math.sin(a);
  return poly.map((ring) =>
    ring.map((p) => {
      const [x, y] = proj.toMetric(p);
      const dx = x - cx, dy = y - cy;
      return proj.toLonLat([cx + dx * cos - dy * sin, cy + dx * sin + dy * cos]);
    }),
  );
}

/** Skaliert ein Polygon um seinen Mittelpunkt; optional getrennt entlang einer gedrehten Achse. */
export function scalePolygon(poly: PolygonCoords, sx: number, sy = sx, axisDeg = 0): PolygonCoords {
  const { proj, cx, cy } = frame(poly);
  const a = (axisDeg * Math.PI) / 180, cos = Math.cos(a), sin = Math.sin(a);
  return poly.map((ring) =>
    ring.map((p) => {
      const [x, y] = proj.toMetric(p);
      const dx = x - cx, dy = y - cy;
      // in Achsrichtung drehen, skalieren, zurückdrehen
      const u = (dx * cos + dy * sin) * sx;
      const v = (-dx * sin + dy * cos) * sy;
      return proj.toLonLat([cx + u * cos - v * sin, cy + u * sin + v * cos]);
    }),
  );
}

/**
 * Maße eines Polygons über das kleinste umschließende Rechteck (geprüft entlang jeder Kante).
 * @returns Länge ≥ Breite in Metern und Winkel der Längsachse in Grad
 */
export function polygonDims(poly: PolygonCoords): { lengthM: number; widthM: number; angleDeg: number } {
  const { proj } = frame(poly);
  const pts = openRing(poly[0]).map((p) => proj.toMetric(p));
  let best = { area: Infinity, l: 0, w: 0, ang: 0 };
  for (let i = 0; i < pts.length; i++) {
    const [x1, y1] = pts[i], [x2, y2] = pts[(i + 1) % pts.length];
    const ang = Math.atan2(y2 - y1, x2 - x1);
    const cos = Math.cos(ang), sin = Math.sin(ang);
    let minU = Infinity, maxU = -Infinity, minV = Infinity, maxV = -Infinity;
    for (const [x, y] of pts) {
      const u = x * cos + y * sin, v = -x * sin + y * cos;
      minU = Math.min(minU, u); maxU = Math.max(maxU, u); minV = Math.min(minV, v); maxV = Math.max(maxV, v);
    }
    const l = maxU - minU, w = maxV - minV;
    if (l * w < best.area) best = { area: l * w, l, w, ang };
  }
  const deg = (best.ang * 180) / Math.PI;
  return best.l >= best.w ? { lengthM: best.l, widthM: best.w, angleDeg: deg } : { lengthM: best.w, widthM: best.l, angleDeg: deg + 90 };
}

/** Setzt Länge und Breite (m) entlang der Hauptachsen */
export function resizePolygon(poly: PolygonCoords, lengthM: number, widthM: number): PolygonCoords {
  const d = polygonDims(poly);
  if (d.lengthM <= 0 || d.widthM <= 0) return poly;
  return scalePolygon(poly, lengthM / d.lengthM, widthM / d.widthM, d.angleDeg);
}
