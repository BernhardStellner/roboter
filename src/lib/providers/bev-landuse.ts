import "server-only";
import proj4 from "proj4";
import type { LonLat } from "@/lib/geo/projection";
import type { PolygonCoords } from "@/lib/geo/types";
import { ProviderUnavailableError, type ProviderResult } from "./types";

/**
 * Nutzungsflächen (NFL) der Digitalen Katastralmappe über den BEV-WMS (Layer DKM_NFL), CC BY 4.0.
 *
 * Nutzungssymbole laut BEV „Schnittstellenbeschreibung Katastralmappe SHP V2.9“ (04.12.2024), Tabelle 8.
 * Für den Gartenplaner relevant:
 *   41 Gebäude · 83 Gebäudenebenflächen · 52 Gärten · 42 Parkplätze · 95 Straßenverkehrsanlagen
 * Die Nutzungsflächen sind Verwaltungsdaten und können veraltet sein → im UI nur als „Vorschlag“.
 */
export const NS_LABELS: Record<number, string> = {
  40: "Dauerkulturanlagen oder Erwerbsgärten",
  41: "Gebäude",
  42: "Parkplätze",
  48: "Äcker, Wiesen oder Weiden",
  52: "Gärten",
  53: "Weingärten",
  55: "Krummholzflächen",
  56: "Wälder",
  57: "Verbuschte Flächen",
  58: "Forststraßen",
  59: "Fließende Gewässer",
  60: "Stehende Gewässer",
  61: "Feuchtgebiete",
  62: "Vegetationsarme Flächen",
  63: "Betriebsflächen",
  64: "Gewässerrandflächen",
  65: "Verkehrsrandflächen",
  72: "Friedhöfe",
  83: "Gebäudenebenflächen",
  84: "Abbauflächen, Halden und Deponien",
  87: "Fels- und Geröllflächen",
  92: "Schienenverkehrsanlagen",
  95: "Straßenverkehrsanlagen",
  96: "Freizeitflächen",
};

export interface LandUseArea {
  id: string;
  ns: number;
  label: string;
  polygon: PolygonCoords;
}

export class BevDkmLandUseProvider {
  readonly id = "bev-dkm-nfl";
  constructor(private readonly wmsUrl: string) {}

  /** Nutzungsflächen im Umkreis (max. ca. 150 m) um eine Position */
  async areasAround(position: LonLat, radiusM = 100): Promise<ProviderResult<LandUseArea[]>> {
    const [x, y] = proj4("EPSG:4326", "EPSG:3857", position);
    // 200 px Bild, 2 m/px (Mercator) → 400 m Ausschnitt; BUFFER in Pixel um den Mittelpunkt
    const half = 200;
    const bufferPx = Math.min(80, Math.max(5, Math.round(radiusM / 2)));
    const params = new URLSearchParams({
      SERVICE: "WMS",
      VERSION: "1.3.0",
      REQUEST: "GetFeatureInfo",
      LAYERS: "DKM_NFL",
      QUERY_LAYERS: "DKM_NFL",
      STYLES: "",
      CRS: "EPSG:3857",
      BBOX: [x - half, y - half, x + half, y + half].join(","),
      WIDTH: "200",
      HEIGHT: "200",
      I: "100",
      J: "100",
      INFO_FORMAT: "application/json",
      FEATURE_COUNT: "200",
      BUFFER: String(bufferPx),
    });
    let json: { features?: { id: string; properties: Record<string, unknown>; geometry: { type: string; coordinates: unknown } }[] };
    try {
      const res = await fetch(`${this.wmsUrl}?${params}`, { signal: AbortSignal.timeout(15_000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      json = await res.json();
    } catch (e) {
      throw new ProviderUnavailableError(this.id, `Nutzungsflächen nicht abrufbar (${(e as Error).message})`);
    }
    const toLL = (c: number[]) => proj4("EPSG:3857", "EPSG:4326", c) as LonLat;
    const out: LandUseArea[] = [];
    for (const f of json.features ?? []) {
      const ns = Number(f.properties.NS);
      const polys: number[][][][] =
        f.geometry.type === "Polygon" ? [f.geometry.coordinates as number[][][]] : f.geometry.type === "MultiPolygon" ? (f.geometry.coordinates as number[][][][]) : [];
      polys.forEach((poly, i) =>
        out.push({ id: polys.length > 1 ? `${f.id}#${i}` : f.id, ns, label: NS_LABELS[ns] ?? `Nutzung ${ns}`, polygon: poly.map((r) => r.map(toLL)) }),
      );
    }
    return { data: out, attribution: { text: "Nutzungsflächen: BEV – Digitale Katastralmappe", url: "https://www.bev.gv.at", license: "CC BY 4.0" } };
  }
}
