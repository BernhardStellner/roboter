import "server-only";
import proj4 from "proj4";
import type { LonLat } from "@/lib/geo/projection";
import type { PolygonCoords } from "@/lib/geo/types";
import { ProviderUnavailableError, type Parcel, type ParcelProvider, type ProviderResult } from "./types";

/**
 * BEV Digitale Katastralmappe (DKM) über den öffentlichen WMS des BEV, CC BY 4.0.
 *
 * Verifiziert am 2026-12-02:
 *   https://data.bev.gv.at/geoserver/BEVdataKAT/wms  Layer DKM_GST (Grundstücke), DKM_NFL (Nutzungsflächen)
 * GetFeatureInfo mit INFO_FORMAT=application/json liefert die Grundstücksgeometrie.
 * Wichtig: In EPSG:3857 abfragen – in EPSG:4326 rundet der Server auf 3 Nachkommastellen (~100 m).
 * Der WFS-Endpunkt antwortet mit "ServiceUnavailable" und wird daher nicht genutzt.
 *
 * Datenschutz: Es werden ausschließlich KG-Nummer und Grundstücksnummer verarbeitet,
 * keine Eigentümerdaten (diese sind im Dienst auch nicht enthalten).
 * Rechtlicher Hinweis: Die DKM ist kein Grenzkataster-Nachweis; Grenzen können um
 * mehrere Meter abweichen. Im UI als "ungefähre Grundstücksgrenze" bezeichnen.
 */

const WEB_MERCATOR = "EPSG:3857";

export class BevDkmWmsParcelProvider implements ParcelProvider {
  readonly id = "bev-dkm-wms";
  constructor(private readonly wmsUrl: string) {}

  async parcelsAt(position: LonLat, opts?: { radiusM?: number }): Promise<ProviderResult<Parcel[]>> {
    const [x, y] = proj4("EPSG:4326", WEB_MERCATOR, position);
    // 1 Pixel = 1 m (Mercator) bei 200×200 Pixel und 200 m Ausschnitt
    const half = 100;
    const radiusPx = Math.min(80, Math.max(0, Math.round(opts?.radiusM ?? 0)));
    const params = new URLSearchParams({
      SERVICE: "WMS",
      VERSION: "1.3.0",
      REQUEST: "GetFeatureInfo",
      LAYERS: "DKM_GST",
      QUERY_LAYERS: "DKM_GST",
      STYLES: "",
      CRS: WEB_MERCATOR,
      BBOX: [x - half, y - half, x + half, y + half].join(","),
      WIDTH: "200",
      HEIGHT: "200",
      I: "100",
      J: "100",
      INFO_FORMAT: "application/json",
      FEATURE_COUNT: radiusPx > 0 ? "30" : "1",
    });
    if (radiusPx > 0) params.set("BUFFER", String(radiusPx));

    let json: { features?: { id: string; properties: Record<string, unknown>; geometry: { type: string; coordinates: unknown } }[] };
    try {
      const res = await fetch(`${this.wmsUrl}?${params}`, { signal: AbortSignal.timeout(10_000), next: { revalidate: 86_400 } } as RequestInit);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      json = await res.json();
    } catch (e) {
      throw new ProviderUnavailableError(this.id, `Katasterdienst nicht erreichbar (${(e as Error).message})`);
    }

    const toLL = (c: number[]) => proj4(WEB_MERCATOR, "EPSG:4326", c) as LonLat;
    const parcels: Parcel[] = [];
    for (const f of json.features ?? []) {
      const polys: number[][][][] =
        f.geometry.type === "Polygon" ? [f.geometry.coordinates as number[][][]] : f.geometry.type === "MultiPolygon" ? (f.geometry.coordinates as number[][][][]) : [];
      polys.forEach((poly, i) => {
        const polygon: PolygonCoords = poly.map((ring) => ring.map(toLL));
        parcels.push({
          id: polys.length > 1 ? `${f.id}#${i}` : f.id,
          kg: String(f.properties.KG ?? ""),
          gnr: String(f.properties.GNR ?? ""),
          polygon,
        });
      });
    }
    return {
      data: parcels,
      attribution: { text: "Kataster: BEV – Digitale Katastralmappe", url: "https://www.bev.gv.at", license: "CC BY 4.0" },
    };
  }
}
