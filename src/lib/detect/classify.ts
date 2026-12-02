import { close, components, dilate, elongation, open, outline, simplifyRing, type Pt } from "./raster";

/**
 * Erkennung von Gebäuden, Bäumen, Hecken und Rasen auf einem 1-m-Raster.
 *
 * Eingangsdaten (alle gleich groß, Zeile 0 = Norden):
 *  - dtm: Geländehöhe, dsm: Oberflächenhöhe (BEV ALS) → nDSM = Objekthöhe über Grund
 *  - rgb: mittlere Luftbildfarbe je Zelle (basemap.at)
 *  - parcel: 1 = Zelle im Grundstück
 *  - cadastreBuilding: 1 = Zelle in einem Kataster-Gebäude
 *
 * Schwellen sind Annahmen und im Code benannt; das Ergebnis bleibt immer ein Vorschlag.
 */
export const DETECT_THRESHOLDS = {
  /** ab dieser Höhe über Grund gilt eine Zelle als Objekt (m) */
  objectHeight: 1.0,
  /** darunter gilt eine Zelle als bodennah (Rasen, Weg) (m) */
  groundHeight: 0.5,
  /** Grünanteil ab dem eine Zelle als Vegetation gilt */
  green: 0.03,
  /** Blau-/Türkisanteil ab dem eine helle Zelle als Pool gilt (Schatten sind auch bläulich, aber dunkel) */
  blue: 0.15,
  poolMinBright: 95,
  /** befestigt: wenig gesättigt, nicht grün, nicht zu dunkel (Schatten) */
  pavedMaxSat: 0.22,
  pavedMinBright: 90,
  /** offener Boden/Beet: Braunanteil */
  brown: 0.12,
  /** Mindestfläche Farbflächen (m²) */
  minColorArea: 4,
  /** mittlere Rauigkeit (|Laplace| der Oberfläche, m) ab der ein Objekt als Vegetation gilt */
  rough: 0.8,
  /** Mindestfläche erkannter Objekte (m²) */
  minObject: 3,
  /** Mindestfläche einer Rasenfläche (m²) */
  minLawn: 12,
  /** Vereinfachung der Umrisse (m) */
  simplify: 0.75,
  /** Mindesthöhe einer Baumspitze (m) */
  treeTop: 3,
};

export type DetectedKind = "building" | "outbuilding" | "tree" | "hedge" | "shrub" | "lawn" | "pool" | "paved" | "soil";

/** Farbmerkmale je Zelle aus dem Luftbild */
export function colorFeatures(r: number, g: number, b: number) {
  const sum = r + g + b;
  if (!(sum > 0)) return { exg: NaN, blue: NaN, sat: NaN, bright: NaN, brown: NaN };
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  return {
    /** Grünanteil (2G − R − B) / (R + G + B) */
    exg: (2 * g - r - b) / sum,
    /** Blau-/Türkisanteil für Pools: (B − R) / Summe, nur wenn Blau nicht deutlich unter Grün liegt */
    blue: b >= g - 10 ? (b - r) / sum : 0,
    /** Sättigung 0–1 */
    sat: max ? (max - min) / max : 0,
    /** Helligkeit 0–255 */
    bright: sum / 3,
    /** Braunanteil (offener Boden, Beete): R deutlich über B, kaum Grün */
    brown: (r - b) / sum,
  };
}

export interface DetectedObject {
  kind: DetectedKind;
  /** Umriss in Rasterkoordinaten (Zellecken) */
  ring: Pt[];
  areaM2: number;
  meanHeightM: number;
  maxHeightM: number;
  /** für Bäume: Lage der höchsten Zelle (Rastermitte) und geschätzter Kronenradius */
  top?: Pt;
  crownRadiusM?: number;
  /** Anteil der Zellen, die im Kataster als Gebäude geführt sind */
  cadastreShare: number;
}

export interface DetectInput {
  w: number;
  h: number;
  dtm: Float32Array;
  dsm: Float32Array;
  rgb: { r: Float32Array; g: Float32Array; b: Float32Array };
  parcel: Uint8Array;
  cadastreBuilding: Uint8Array;
}

export interface DetectOutput {
  objects: DetectedObject[];
  /** Zellen, die als Rasen erkannt wurden (vor der Vereinfachung) */
  lawnMask: Uint8Array;
  ndsm: Float32Array;
}

export function detect(inp: DetectInput, t = DETECT_THRESHOLDS): DetectOutput {
  const { w, h, dtm, dsm, rgb, parcel, cadastreBuilding } = inp;
  const n = w * h;
  const exg = new Float32Array(n), blue = new Float32Array(n), sat = new Float32Array(n), bright = new Float32Array(n), brown = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const f = colorFeatures(rgb.r[i], rgb.g[i], rgb.b[i]);
    exg[i] = f.exg; blue[i] = f.blue; sat[i] = f.sat; bright[i] = f.bright; brown[i] = f.brown;
  }
  const ndsm = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const v = dsm[i] - dtm[i];
    ndsm[i] = Number.isFinite(v) ? Math.max(0, v) : NaN;
  }
  // Rauigkeit der Oberfläche
  const rough = new Float32Array(n).fill(NaN);
  for (let r = 1; r < h - 1; r++) {
    for (let c = 1; c < w - 1; c++) {
      const k = r * w + c;
      const v = 4 * dsm[k] - dsm[k - 1] - dsm[k + 1] - dsm[k - w] - dsm[k + w];
      if (Number.isFinite(v)) rough[k] = Math.abs(v);
    }
  }

  // Objekte: hohe Zellen im (leicht erweiterten) Grundstück
  const parcelPlus = dilate(dilate(parcel, w, h), w, h);
  const high = new Uint8Array(n);
  for (let i = 0; i < n; i++) high[i] = parcelPlus[i] && ndsm[i] >= t.objectHeight ? 1 : 0;
  const { comps } = components(high, w, h);

  const objects: DetectedObject[] = [];
  /** Zellen fester Objekte (Gebäude, Überdachungen) – dort ist kein Rasen */
  const solid = new Uint8Array(n);
  for (const comp of comps) {
    const cells = comp.cells.filter((k) => parcel[k]);
    if (cells.length < t.minObject) continue;
    let sumH = 0, maxH = 0, top = cells[0], greenN = 0, sumR = 0, nR = 0, cad = 0;
    for (const k of cells) {
      sumH += ndsm[k];
      if (ndsm[k] > maxH) { maxH = ndsm[k]; top = k; }
      if (exg[k] >= t.green) greenN++;
      if (Number.isFinite(rough[k])) { sumR += rough[k]; nR++; }
      if (cadastreBuilding[k]) cad++;
    }
    const meanH = sumH / cells.length;
    const greenShare = greenN / cells.length;
    const meanRough = nR ? sumR / nR : 0;
    const cadastreShare = cad / cells.length;
    const vegetation = greenShare >= 0.4 || meanRough >= t.rough;
    const base = { areaM2: cells.length, meanHeightM: meanH, maxHeightM: maxH, cadastreShare };
    const ring = () => simplifyRing(outline(cells, w), t.simplify);

    let kind: DetectedKind;
    if (cadastreShare >= 0.5 || (!vegetation && meanH >= 2)) kind = cadastreShare >= 0.5 || cells.length >= 40 ? "building" : "outbuilding";
    else if (vegetation) {
      const { length, width } = elongation(cells, w);
      if (length / width >= 3 && width <= 4.5) kind = "hedge";
      else if (maxH >= 2.5) kind = "tree";
      else kind = "shrub";
    } else kind = "outbuilding";

    if (kind === "tree") {
      // Einzelbäume über lokale Höhenmaxima trennen (Kronen können zusammenwachsen)
      const tops = localMaxima(cells, ndsm, w, h, t.treeTop);
      const perTree = cells.length / Math.max(1, tops.length);
      for (const k of (tops.length ? tops : [top]).filter((j) => parcel[j] && !cadastreBuilding[j])) {
        objects.push({ kind: "tree", ring: [], ...base, maxHeightM: ndsm[k], top: [(k % w) + 0.5, Math.floor(k / w) + 0.5], crownRadiusM: Math.sqrt(perTree / Math.PI) });
      }
    } else {
      if (kind === "building" || kind === "outbuilding") for (const k of cells) solid[k] = 1;
      objects.push({ kind, ring: ring(), ...base });
    }
  }

  // Farbflächen am Boden: Pool/Teich (blau), befestigt (grau), offener Boden/Beet (braun)
  const free = (i: number) => parcel[i] && !cadastreBuilding[i] && !solid[i] && !(ndsm[i] >= t.objectHeight);
  const colorClass = (kind: "pool" | "paved" | "soil", test: (i: number) => boolean) => {
    let m: Uint8Array = new Uint8Array(n);
    for (let i = 0; i < n; i++) m[i] = free(i) && test(i) ? 1 : 0;
    m = open(close(m, w, h), w, h);
    for (const comp of components(m, w, h).comps) {
      const cells = comp.cells.filter((k) => parcel[k]);
      if (cells.length < t.minColorArea) continue;
      objects.push({ kind, ring: simplifyRing(outline(cells, w), t.simplify), areaM2: cells.length, meanHeightM: 0, maxHeightM: 0, cadastreShare: 0 });
      if (kind === "pool") for (const k of cells) solid[k] = 1;
    }
  };
  colorClass("pool", (i) => blue[i] >= t.blue && bright[i] >= t.poolMinBright);
  colorClass("paved", (i) => exg[i] < 0.01 && blue[i] < t.blue && sat[i] <= t.pavedMaxSat && bright[i] >= t.pavedMinBright);
  colorClass("soil", (i) => exg[i] < 0.01 && brown[i] >= t.brown && sat[i] > t.pavedMaxSat && bright[i] >= 60);

  // Rasen: im Luftbild grün, im Grundstück, kein Gebäude. Vegetation (Baumkronen) zählt mit, weil darunter
  // meist gemäht wird und das Höhenmodell älter sein kann als das Luftbild (gefällte Bäume).
  let lawn: Uint8Array = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    lawn[i] = parcel[i] && !cadastreBuilding[i] && !solid[i] && exg[i] >= t.green ? 1 : 0;
  }
  lawn = open(close(lawn, w, h), w, h);
  for (let i = 0; i < n; i++) if (!parcel[i] || cadastreBuilding[i]) lawn[i] = 0;
  const lawnComps = components(lawn, w, h).comps;
  for (const comp of lawnComps) {
    if (comp.cells.length < t.minLawn) continue;
    objects.push({
      kind: "lawn",
      ring: simplifyRing(outline(comp.cells, w), t.simplify),
      areaM2: comp.cells.length,
      meanHeightM: 0,
      maxHeightM: 0,
      cadastreShare: 0,
    });
  }
  return { objects, lawnMask: lawn, ndsm };
}

/** Lokale Maxima (5×5-Fenster) mit Mindesthöhe; Maxima näher als 3 m werden zusammengefasst (höchstes bleibt). */
function localMaxima(cells: number[], ndsm: Float32Array, w: number, h: number, minH: number): number[] {
  const inComp = new Set(cells);
  const cand: number[] = [];
  for (const k of cells) {
    const v = ndsm[k];
    if (!(v >= minH)) continue;
    const r = Math.floor(k / w), c = k % w;
    let isMax = true;
    for (let dr = -2; dr <= 2 && isMax; dr++) {
      for (let dc = -2; dc <= 2; dc++) {
        const rr = r + dr, cc = c + dc;
        if (rr < 0 || cc < 0 || rr >= h || cc >= w) continue;
        const j = rr * w + cc;
        if (j !== k && inComp.has(j) && ndsm[j] > v) { isMax = false; break; }
      }
    }
    if (isMax) cand.push(k);
  }
  cand.sort((a, b) => ndsm[b] - ndsm[a]);
  const kept: number[] = [];
  for (const k of cand) {
    const r = Math.floor(k / w), c = k % w;
    if (kept.every((j) => Math.hypot(Math.floor(j / w) - r, (j % w) - c) >= 3)) kept.push(k);
  }
  return kept.slice(0, 25);
}
