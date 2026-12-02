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
