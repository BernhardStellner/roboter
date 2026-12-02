import type { LonLat } from "./projection";

type Px = [number, number];

export interface SnapTargets {
  /** Ringe (Polygon-Außen- und Innenringe) und Linien in WGS84 */
  lines: LonLat[][];
}

function closestOnSegment(p: Px, a: Px, b: Px): Px {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const len2 = dx * dx + dy * dy;
  if (len2 === 0) return a;
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len2));
  return [a[0] + t * dx, a[1] + t * dy];
}

/**
 * Einrasten an Grundstücks-, Gebäude- und Zonenkanten in Bildschirm-Pixeln.
 * Eckpunkte haben Vorrang (vertexPx), danach Kanten (edgePx).
 * project/unproject kommen vom Karten-Adapter.
 */
export function findSnap(
  pointer: Px,
  targets: SnapTargets,
  project: (lng: number, lat: number) => { x: number; y: number },
  unproject: (x: number, y: number) => { lng: number; lat: number },
  opts: { vertexPx?: number; edgePx?: number } = {},
): LonLat | undefined {
  const vertexPx = opts.vertexPx ?? 14;
  const edgePx = opts.edgePx ?? 10;
  let bestV: { d: number; ll: LonLat } | null = null;
  let bestE: { d: number; px: Px } | null = null;
  for (const line of targets.lines) {
    const pts: Px[] = line.map(([lng, lat]) => {
      const p = project(lng, lat);
      return [p.x, p.y];
    });
    for (let i = 0; i < pts.length; i++) {
      const d = Math.hypot(pts[i][0] - pointer[0], pts[i][1] - pointer[1]);
      if (d <= vertexPx && (!bestV || d < bestV.d)) bestV = { d, ll: line[i] };
      if (i > 0) {
        const c = closestOnSegment(pointer, pts[i - 1], pts[i]);
        const de = Math.hypot(c[0] - pointer[0], c[1] - pointer[1]);
        if (de <= edgePx && (!bestE || de < bestE.d)) bestE = { d: de, px: c };
      }
    }
  }
  if (bestV) return bestV.ll;
  if (bestE) {
    const u = unproject(bestE.px[0], bestE.px[1]);
    return [u.lng, u.lat];
  }
  return undefined;
}
