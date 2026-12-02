import "server-only";
import { fromUrl, type GeoTIFF } from "geotiff";
import proj4 from "proj4";
import { ProviderUnavailableError, type ElevationProvider, type ElevationWindow, type ProviderResult } from "./types";

/**
 * BEV ALS-Höhenraster 1 m (Gelände DTM und Oberfläche DSM), CC BY 4.0.
 *
 * Verifiziert am 2026-12-02: Cloud-Optimized GeoTIFF (BigTIFF, Float32, LZW, 512er-Kacheln),
 * 50 × 50 km Kacheln in EPSG:3035, Dateiname nach linker unterer Ecke:
 *   https://data.bev.gv.at/download/ALS/{DTM|DSM}/{stichtag}/ALS_{DTM|DSM}_CRS3035RES50000mN{N}E{E}.tif
 * Der Server unterstützt HTTP-Range-Requests, daher werden nur die benötigten
 * Rasterblöcke (je ~80 KB) geladen, nicht die 4,7-GB-Datei.
 */

proj4.defs(
  "EPSG:3035",
  "+proj=laea +lat_0=52 +lon_0=10 +x_0=4321000 +y_0=3210000 +ellps=GRS80 +towgs84=0,0,0,0,0,0,0 +units=m +no_defs",
);

const TILE = 50_000;
const NODATA = -9999;

export interface BevElevationConfig {
  /** Basis ohne Modell, z. B. https://data.bev.gv.at/download/ALS */
  baseUrl: string;
  stichtag: string; // z. B. 20250915
  /** DTM = Geländemodell, DSM = Oberflächenmodell (mit Gebäuden und Vegetation). Verifiziert 2026-12-02, gleiche Kachelung. */
  model?: "DTM" | "DSM";
}

export class BevAlsDtmProvider implements ElevationProvider {
  readonly id: string;
  private readonly model: "DTM" | "DSM";
  private cache = new Map<string, Promise<GeoTIFF>>();

  constructor(private readonly cfg: BevElevationConfig) {
    this.model = cfg.model ?? "DTM";
    this.id = `bev-als-${this.model.toLowerCase()}-1m`;
  }

  private tileUrl(n: number, e: number) {
    return `${this.cfg.baseUrl}/${this.model}/${this.cfg.stichtag}/ALS_${this.model}_CRS3035RES50000mN${n}E${e}.tif`;
  }

  private open(n: number, e: number): Promise<GeoTIFF> {
    const url = this.tileUrl(n, e);
    let p = this.cache.get(url);
    if (!p) {
      p = fromUrl(url, { allowFullFile: false });
      p.catch(() => this.cache.delete(url));
      this.cache.set(url, p);
    }
    return p;
  }

  async window(bbox: [number, number, number, number]): Promise<ProviderResult<ElevationWindow>> {
    const [minLon, minLat, maxLon, maxLat] = bbox;
    const corners = [
      [minLon, minLat],
      [minLon, maxLat],
      [maxLon, minLat],
      [maxLon, maxLat],
    ].map((c) => proj4("EPSG:4326", "EPSG:3035", c));
    const minX = Math.floor(Math.min(...corners.map((c) => c[0])));
    const maxX = Math.ceil(Math.max(...corners.map((c) => c[0])));
    const minY = Math.floor(Math.min(...corners.map((c) => c[1])));
    const maxY = Math.ceil(Math.max(...corners.map((c) => c[1])));
    const width = maxX - minX;
    const height = maxY - minY;
    if (width * height > 1_000_000) throw new ProviderUnavailableError(this.id, "Ausschnitt zu groß (max. 1 km²)");

    const values = new Float32Array(width * height).fill(NaN);
    try {
      for (let tn = Math.floor(minY / TILE) * TILE; tn < maxY; tn += TILE) {
        for (let te = Math.floor(minX / TILE) * TILE; te < maxX; te += TILE) {
          const tiff = await this.open(tn, te);
          const img = await tiff.getImage();
          const [ox, oy] = img.getOrigin(); // linke obere Ecke (Pixelkante)
          const x0 = Math.max(minX, te), x1 = Math.min(maxX, te + TILE);
          const y0 = Math.max(minY, tn), y1 = Math.min(maxY, tn + TILE);
          const col0 = Math.round(x0 - ox), col1 = Math.round(x1 - ox);
          const row0 = Math.round(oy - y1), row1 = Math.round(oy - y0);
          const ras = (await img.readRasters({ window: [col0, row0, col1, row1], samples: [0] })) as unknown as Float32Array[];
          const band = ras[0];
          const w = col1 - col0;
          for (let r = 0; r < row1 - row0; r++) {
            for (let c = 0; c < w; c++) {
              const v = band[r * w + c];
              const gx = x0 - minX + c;
              const gy = maxY - y1 + r;
              values[gy * width + gx] = v === NODATA ? NaN : v;
            }
          }
        }
      }
    } catch (e) {
      if (e instanceof ProviderUnavailableError) throw e;
      throw new ProviderUnavailableError(this.id, `Höhendaten nicht abrufbar (${(e as Error).message})`);
    }

    return {
      data: { width, height, cellSize: 1, values, originX: minX, originY: maxY, crs: "EPSG:3035", isTerrainModel: this.model === "DTM" },
      attribution: {
        text: this.model === "DTM" ? "Höhendaten: BEV – ALS Geländehöhenraster 1 m" : "Höhendaten: BEV – ALS Oberflächenhöhenraster 1 m",
        url: "https://www.bev.gv.at",
        license: "CC BY 4.0",
      },
      dataDate: `${this.cfg.stichtag.slice(0, 4)}-${this.cfg.stichtag.slice(4, 6)}-${this.cfg.stichtag.slice(6, 8)}`,
    };
  }
}
