import type { LonLat } from "@/lib/geo/projection";
import type { PolygonCoords } from "@/lib/geo/types";
import type { ElevationGrid } from "@/lib/terrain/slope";

/**
 * Modulare Provider-Schnittstellen. Jede Datenquelle ist austauschbar;
 * die aktive Implementierung wird über settings/geodata_providers gewählt.
 * Jeder Provider liefert Herkunft + Lizenzhinweis mit, damit die
 * Namensnennung in UI und PDF automatisch korrekt erfolgt.
 */

export interface Attribution {
  /** z. B. "Datenquelle: basemap.at" */
  text: string;
  url: string;
  license: string;
}

export interface ProviderResult<T> {
  data: T;
  attribution: Attribution;
  /** Datenstand laut Quelle, ISO-Datum, falls bekannt */
  dataDate?: string;
}

export interface GeocodeHit {
  label: string;
  position: LonLat;
  street?: string;
  houseNumber?: string;
  postcode?: string;
  city?: string;
  /** Treffer ist eine exakte Hausadresse (nicht nur Straße/Ort) */
  precise: boolean;
}

export interface GeocodingProvider {
  readonly id: string;
  search(query: string, opts?: { limit?: number; near?: LonLat }): Promise<ProviderResult<GeocodeHit[]>>;
}

export interface OrthophotoProvider {
  readonly id: string;
  /** XYZ/WMTS-Kachel-URL-Templates für MapLibre */
  tiles(): { ortho: string; street: string; overlay: string; maxZoom: number; attribution: Attribution };
}

export interface Parcel {
  id: string;
  /** Katastralgemeinde-Nummer */
  kg: string;
  /** Grundstücksnummer */
  gnr: string;
  polygon: PolygonCoords;
}

export interface ParcelProvider {
  readonly id: string;
  /** Grundstück(e) an einer Position, optional mit Nachbarn im Umkreis (Pixel-Puffer der Abfrage). */
  parcelsAt(position: LonLat, opts?: { radiusM?: number }): Promise<ProviderResult<Parcel[]>>;
}

export interface BuildingFootprint {
  id: string;
  polygon: PolygonCoords;
  kind: "gebaeude" | "nebengebaeude" | "unbekannt";
}

export interface BuildingProvider {
  readonly id: string;
  buildingsIn(bbox: [number, number, number, number]): Promise<ProviderResult<BuildingFootprint[]>>;
}

export interface ElevationWindow extends ElevationGrid {
  /** Ursprung (linke obere Ecke) und Koordinatensystem des Rasters */
  originX: number;
  originY: number;
  crs: string;
  /** true = Geländemodell (DGM/DTM), false = Oberflächenmodell */
  isTerrainModel: boolean;
}

export interface ElevationProvider {
  readonly id: string;
  /** Höhenraster für eine WGS84-Bounding-Box [minLon, minLat, maxLon, maxLat] */
  window(bbox: [number, number, number, number]): Promise<ProviderResult<ElevationWindow>>;
}

export interface RouteResult {
  distanceM: number;
  durationS: number;
}

export interface RoutingProvider {
  readonly id: string;
  /** null-Ergebnis ist nicht erlaubt: bei Fehler wird geworfen, damit nie Luftlinie verwendet wird */
  route(from: LonLat, to: LonLat): Promise<ProviderResult<RouteResult>>;
}

export class ProviderUnavailableError extends Error {
  constructor(
    public readonly providerId: string,
    message: string,
  ) {
    super(`${providerId}: ${message}`);
    this.name = "ProviderUnavailableError";
  }
}
