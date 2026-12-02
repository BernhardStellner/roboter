/**
 * Raster-Hilfsfunktionen für die Objekterkennung auf 1-m-Rastern.
 * Konvention: Zeile 0 = Norden, Spalte 0 = Westen; Zellmittelpunkt (c + 0.5, r + 0.5) in Rasterkoordinaten.
 * Ringe werden in Rasterkoordinaten (Zellecken) geliefert: x = Spalte, y = Zeile.
 */

export type Pt = [number, number];

/** Füllt alle Zellen, deren Mittelpunkt in einem der Polygone liegt (Gerade-Ungerade-Regel je Polygon). */
export function rasterizePolygons(polys: Pt[][][], w: number, h: number): Uint8Array {
  const out = new Uint8Array(w * h);
  for (const poly of polys) {
    const edges: [number, number, number, number][] = [];
    for (const ring of poly) {
      for (let i = 0, n = ring.length; i < n; i++) {
        const a = ring[i], b = ring[(i + 1) % n];
        if (a[1] !== b[1]) edges.push([a[0], a[1], b[0], b[1]]);
      }
    }
    for (let r = 0; r < h; r++) {
      const y = r + 0.5;
      const xs: number[] = [];
      for (const [x1, y1, x2, y2] of edges) {
        if ((y1 <= y && y2 > y) || (y2 <= y && y1 > y)) xs.push(x1 + ((y - y1) / (y2 - y1)) * (x2 - x1));
      }
      xs.sort((p, q) => p - q);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        const c0 = Math.max(0, Math.ceil(xs[k] - 0.5));
        const c1 = Math.min(w - 1, Math.floor(xs[k + 1] - 0.5));
        for (let c = c0; c <= c1; c++) out[r * w + c] = 1;
      }
    }
  }
  return out;
}

export interface Component {
  id: number;
  cells: number[];
}

/** Zusammenhängende Bereiche (8er-Nachbarschaft) einer Maske */
export function components(mask: Uint8Array, w: number, h: number): { labels: Int32Array; comps: Component[] } {
  const labels = new Int32Array(w * h).fill(-1);
  const comps: Component[] = [];
  const stack: number[] = [];
  for (let i = 0; i < mask.length; i++) {
    if (!mask[i] || labels[i] >= 0) continue;
    const id = comps.length;
    const cells: number[] = [];
    labels[i] = id;
    stack.push(i);
    while (stack.length) {
      const k = stack.pop()!;
      cells.push(k);
      const r = Math.floor(k / w), c = k % w;
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if (!dr && !dc) continue;
          const rr = r + dr, cc = c + dc;
          if (rr < 0 || cc < 0 || rr >= h || cc >= w) continue;
          const j = rr * w + cc;
          if (mask[j] && labels[j] < 0) {
            labels[j] = id;
            stack.push(j);
          }
        }
      }
    }
    comps.push({ id, cells });
  }
  return { labels, comps };
}

function morph(mask: Uint8Array, w: number, h: number, dilate: boolean): Uint8Array {
  const out = new Uint8Array(w * h);
  for (let r = 0; r < h; r++) {
    for (let c = 0; c < w; c++) {
      let v = dilate ? 0 : 1;
      for (let dr = -1; dr <= 1 && (dilate ? !v : v); dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          const rr = r + dr, cc = c + dc;
          if (rr < 0 || cc < 0 || rr >= h || cc >= w) continue; // Rasterrand neutral
          const m = mask[rr * w + cc];
          if (dilate && m) { v = 1; break; }
          if (!dilate && !m) { v = 0; break; }
        }
      }
      out[r * w + c] = v;
    }
  }
  return out;
}
export const dilate = (m: Uint8Array, w: number, h: number) => morph(m, w, h, true);
export const erode = (m: Uint8Array, w: number, h: number) => morph(m, w, h, false);
/** Schließen: kleine Lücken füllen */
export const close = (m: Uint8Array, w: number, h: number) => erode(dilate(m, w, h), w, h);
/** Öffnen: kleine Ausreißer entfernen */
export const open = (m: Uint8Array, w: number, h: number) => dilate(erode(m, w, h), w, h);

function ringArea(r: Pt[]): number {
  let a = 0;
  for (let i = 0, n = r.length; i < n; i++) {
    const p = r[i], q = r[(i + 1) % n];
    a += p[0] * q[1] - q[0] * p[1];
  }
  return a / 2;
}

/**
 * Außenumriss einer Zellmenge als Ring auf den Zellecken.
 * Randkanten werden so gerichtet, dass die Zelle links liegt, und zu Ringen verkettet; der größte Ring ist der Außenrand.
 */
export function outline(cells: number[], w: number): Pt[] {
  const set = new Set(cells);
  const has = (r: number, c: number) => c >= 0 && c < w && r >= 0 && set.has(r * w + c);
  const next = new Map<string, Pt[]>();
  const add = (a: Pt, b: Pt) => {
    const k = `${a[0]},${a[1]}`;
    const l = next.get(k);
    if (l) l.push(b);
    else next.set(k, [b]);
  };
  for (const k of cells) {
    const r = Math.floor(k / w), c = k % w;
    // Kanten im Uhrzeigersinn in Bildkoordinaten (y nach unten)
    if (!has(r - 1, c)) add([c, r], [c + 1, r]);
    if (!has(r, c + 1)) add([c + 1, r], [c + 1, r + 1]);
    if (!has(r + 1, c)) add([c + 1, r + 1], [c, r + 1]);
    if (!has(r, c - 1)) add([c, r + 1], [c, r]);
  }
  const rings: Pt[][] = [];
  while (next.size) {
    const startKey = next.keys().next().value as string;
    const [sx, sy] = startKey.split(",").map(Number);
    const ring: Pt[] = [[sx, sy]];
    let cur: Pt = [sx, sy];
    for (let guard = 0; guard < 1_000_000; guard++) {
      const k = `${cur[0]},${cur[1]}`;
      const l = next.get(k);
      if (!l || !l.length) break;
      const nb = l.pop()!;
      if (!l.length) next.delete(k);
      if (nb[0] === sx && nb[1] === sy) break;
      ring.push(nb);
      cur = nb;
    }
    rings.push(ring);
  }
  rings.sort((a, b) => Math.abs(ringArea(b)) - Math.abs(ringArea(a)));
  return removeCollinear(rings[0] ?? []);
}

function removeCollinear(r: Pt[]): Pt[] {
  if (r.length < 4) return r;
  const out: Pt[] = [];
  for (let i = 0, n = r.length; i < n; i++) {
    const a = r[(i - 1 + n) % n], b = r[i], c = r[(i + 1) % n];
    if ((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]) !== 0) out.push(b);
  }
  return out;
}

/** Douglas-Peucker für geschlossene Ringe */
export function simplifyRing(ring: Pt[], tol: number): Pt[] {
  if (ring.length <= 4) return ring;
  // am weitesten vom ersten Punkt entfernten Punkt als zweiten Anker wählen
  let far = 0, fd = -1;
  for (let i = 1; i < ring.length; i++) {
    const d = Math.hypot(ring[i][0] - ring[0][0], ring[i][1] - ring[0][1]);
    if (d > fd) { fd = d; far = i; }
  }
  const a = dp(ring.slice(0, far + 1), tol);
  const b = dp([...ring.slice(far), ring[0]], tol);
  const out = [...a.slice(0, -1), ...b.slice(0, -1)];
  return out.length >= 3 ? out : ring;
}

function dp(pts: Pt[], tol: number): Pt[] {
  if (pts.length <= 2) return pts;
  const [x1, y1] = pts[0], [x2, y2] = pts[pts.length - 1];
  const len = Math.hypot(x2 - x1, y2 - y1) || 1e-9;
  let idx = 0, max = -1;
  for (let i = 1; i < pts.length - 1; i++) {
    const d = Math.abs((x2 - x1) * (y1 - pts[i][1]) - (x1 - pts[i][0]) * (y2 - y1)) / len;
    if (d > max) { max = d; idx = i; }
  }
  if (max <= tol) return [pts[0], pts[pts.length - 1]];
  return [...dp(pts.slice(0, idx + 1), tol).slice(0, -1), ...dp(pts.slice(idx), tol)];
}

/** Hauptachsen einer Zellmenge: Länge, Breite (Standardabweichungen × 4 ≈ Ausdehnung) */
export function elongation(cells: number[], w: number): { length: number; width: number } {
  let sx = 0, sy = 0;
  for (const k of cells) { sx += k % w; sy += Math.floor(k / w); }
  const n = cells.length, mx = sx / n, my = sy / n;
  let xx = 0, yy = 0, xy = 0;
  for (const k of cells) {
    const dx = (k % w) - mx, dy = Math.floor(k / w) - my;
    xx += dx * dx; yy += dy * dy; xy += dx * dy;
  }
  xx /= n; yy /= n; xy /= n;
  const t = (xx + yy) / 2, d = Math.sqrt(((xx - yy) / 2) ** 2 + xy * xy);
  const l1 = Math.max(t + d, 1 / 12), l2 = Math.max(t - d, 1 / 12);
  return { length: Math.sqrt(12 * l1), width: Math.sqrt(12 * l2) };
}
