/**
 * 3D-Geländeansicht für die Karte: erzeugt im Browser Höhenkacheln (Terrarium-Kodierung)
 * aus dem BEV-Geländemodell (ALS DTM 1 m, CC BY 4.0) für die Umgebung des Gartens.
 * Kein eigener Server nötig – die Kacheln entstehen über ein MapLibre-Protokoll direkt im Browser.
 *
 * Gezeigt werden relative Höhen (tiefster Punkt = 0). Zum Rand des Ausschnitts hin wird das
 * Relief sanft auf 0 ausgeblendet, damit keine Kante zum Umland entsteht.
 */
import maplibregl, { type Map as MLMap } from "maplibre-gl";
import proj4 from "proj4";
import { providers } from "@/lib/providers/registry";
import type { ElevationWindow } from "@/lib/providers/types";

const PROTOCOL = "rothdem";
const SOURCE = "dem3d";
const TILE = 256;

type Dem = { win: ElevationWindow; zmin: number; bbox: [number, number, number, number]; fadeM: number };
let current: Dem | null = null;
let registered = false;

function sample(d: Dem, x: number, y: number): number {
  const { win } = d;
  const c = x - win.originX - 0.5, r = win.originY - y - 0.5;
  const c0 = Math.floor(c), r0 = Math.floor(r);
  if (c0 < 0 || r0 < 0 || c0 + 1 >= win.width || r0 + 1 >= win.height) return NaN;
  const fx = c - c0, fy = r - r0, v = win.values;
  const a = v[r0 * win.width + c0], b = v[r0 * win.width + c0 + 1], e = v[(r0 + 1) * win.width + c0], f = v[(r0 + 1) * win.width + c0 + 1];
  if (![a, b, e, f].every(Number.isFinite)) return [a, b, e, f].find(Number.isFinite) ?? NaN;
  return (a * (1 - fx) + b * fx) * (1 - fy) + (e * (1 - fx) + f * fx) * fy;
}

const tileLon = (x: number, z: number) => (x / 2 ** z) * 360 - 180;
const tileLat = (y: number, z: number) => (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / 2 ** z))) * 180) / Math.PI;

/** Höhenkachel als PNG (Terrarium: Höhe = R·256 + G + B/256 − 32768) */
async function renderTile(z: number, x: number, y: number): Promise<ArrayBuffer> {
  const d = current;
  const img = new ImageData(TILE, TILE);
  const px = img.data;
  // Hintergrund = Höhe 0
  for (let i = 0; i < px.length; i += 4) {
    px[i] = 128;
    px[i + 3] = 255;
  }
  if (d) {
    const [w, s, e, n] = d.bbox;
    const mPerDegLat = 111_320, mPerDegLon = 111_320 * Math.cos((((s + n) / 2) * Math.PI) / 180);
    // Eckpunkte der Kachel in EPSG:3035, dazwischen linear (auf Kachelgröße ausreichend genau)
    const lon0 = tileLon(x, z), lon1 = tileLon(x + 1, z), lat0 = tileLat(y, z), lat1 = tileLat(y + 1, z);
    const P = (lon: number, lat: number) => proj4("EPSG:4326", "EPSG:3035", [lon, lat]) as [number, number];
    const tl = P(lon0, lat0), tr = P(lon1, lat0), bl = P(lon0, lat1), br = P(lon1, lat1);
    for (let j = 0; j < TILE; j++) {
      const v = (j + 0.5) / TILE;
      const lat = lat0 + (lat1 - lat0) * v; // innerhalb einer Kachel genau genug
      for (let i = 0; i < TILE; i++) {
        const u = (i + 0.5) / TILE;
        const lon = lon0 + (lon1 - lon0) * u;
        if (lon < w || lon > e || lat < s || lat > n) continue;
        const X = (tl[0] * (1 - u) + tr[0] * u) * (1 - v) + (bl[0] * (1 - u) + br[0] * u) * v;
        const Y = (tl[1] * (1 - u) + tr[1] * u) * (1 - v) + (bl[1] * (1 - u) + br[1] * u) * v;
        const h = sample(d, X, Y);
        if (!Number.isFinite(h)) continue;
        const edge = Math.min((lon - w) * mPerDegLon, (e - lon) * mPerDegLon, (lat - s) * mPerDegLat, (n - lat) * mPerDegLat);
        const t = Math.min(1, Math.max(0, edge / d.fadeM));
        const fade = t * t * (3 - 2 * t);
        const val = Math.max(0, (h - d.zmin) * fade) + 32768;
        const k = (j * TILE + i) * 4;
        px[k] = Math.floor(val / 256);
        px[k + 1] = Math.floor(val) % 256;
        px[k + 2] = Math.floor((val - Math.floor(val)) * 256);
      }
    }
  }
  if (typeof OffscreenCanvas !== "undefined") {
    const c = new OffscreenCanvas(TILE, TILE);
    c.getContext("2d")!.putImageData(img, 0, 0);
    return (await c.convertToBlob({ type: "image/png" })).arrayBuffer();
  }
  const c = document.createElement("canvas");
  c.width = c.height = TILE;
  c.getContext("2d")!.putImageData(img, 0, 0);
  const blob = await new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("png"))), "image/png"));
  return blob.arrayBuffer();
}

function ensureProtocol() {
  if (registered) return;
  registered = true;
  maplibregl.addProtocol(PROTOCOL, async (params) => {
    const m = params.url.match(/(\d+)\/(\d+)\/(\d+)/);
    if (!m) throw new Error("bad tile url");
    return { data: await renderTile(+m[1], +m[2], +m[3]) };
  });
}

/**
 * Lädt das Geländemodell rund um die Fläche und schaltet die 3D-Ansicht ein.
 * @param bbox Fläche des Gartens [W, S, O, N] in Grad
 * @returns Höhenunterschied innerhalb der Gartenfläche in Metern
 */
export async function showTerrain3D(m: MLMap, bbox: [number, number, number, number], exaggeration = 1): Promise<{ reliefM: number }> {
  const margin = 60; // m Umgebung, davon 40 m Ausblendung
  const [w, s, e, n] = bbox;
  const dLat = margin / 111_320, dLon = margin / (111_320 * Math.cos((((s + n) / 2) * Math.PI) / 180));
  const outer: [number, number, number, number] = [w - dLon, s - dLat, e + dLon, n + dLat];
  const r = await providers.elevation().window(outer);
  const win = r.data;
  let zmin = Infinity;
  for (const v of win.values) if (Number.isFinite(v) && v < zmin) zmin = v;
  if (!Number.isFinite(zmin)) throw new Error("Keine Höhendaten");
  // Höhenunterschied nur innerhalb der Gartenfläche (Rechteck um die Mähflächen)
  let gmin = Infinity, gmax = -Infinity;
  const steps = 40;
  for (let i = 0; i <= steps; i++)
    for (let j = 0; j <= steps; j++) {
      const [X, Y] = proj4("EPSG:4326", "EPSG:3035", [w + ((e - w) * i) / steps, s + ((n - s) * j) / steps]) as [number, number];
      const h = sample({ win, zmin, bbox: outer, fadeM: 40 }, X, Y);
      if (!Number.isFinite(h)) continue;
      if (h < gmin) gmin = h;
      if (h > gmax) gmax = h;
    }
  current = { win, zmin, bbox: outer, fadeM: 40 };
  ensureProtocol();
  hideTerrain3D(m, false);
  m.addSource(SOURCE, { type: "raster-dem", tiles: [`${PROTOCOL}://{z}/{x}/{y}?v=${Date.now()}`], tileSize: TILE, encoding: "terrarium", maxzoom: 17, bounds: outer });
  m.setTerrain({ source: SOURCE, exaggeration });
  m.easeTo({ pitch: 62, bearing: m.getBearing() || -25, duration: 1200 });
  return { reliefM: Number.isFinite(gmin) ? gmax - gmin : 0 };
}

export function setTerrainExaggeration(m: MLMap, exaggeration: number) {
  if (m.getSource(SOURCE)) m.setTerrain({ source: SOURCE, exaggeration });
}

export function hideTerrain3D(m: MLMap, flatten = true) {
  if (m.getTerrain()) m.setTerrain(null);
  if (m.getSource(SOURCE)) m.removeSource(SOURCE);
  if (flatten) m.easeTo({ pitch: 0, bearing: 0, duration: 800 });
}
