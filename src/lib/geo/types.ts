import type { LonLat } from "./projection";

/** Polygon als Liste von Ringen (erster Ring außen, weitere Löcher), WGS84. */
export type PolygonCoords = LonLat[][];

export const OBSTACLE_KINDS = [
  "haus",
  "garage",
  "gartenhaus",
  "terrasse",
  "pool",
  "teich",
  "blumenbeet",
  "gemuesebeet",
  "baum",
  "hecke",
  "spielgeraet",
  "nicht_maehen",
  "sonstiges",
] as const;
export type ObstacleKind = (typeof OBSTACLE_KINDS)[number];

export const POINT_KINDS = ["ladestation", "rtk_antenne", "stromanschluss"] as const;
export type PointKind = (typeof POINT_KINDS)[number];

export interface MowingZone {
  id: string;
  name: string;
  color: string;
  polygon: PolygonCoords;
}

export interface Obstacle {
  id: string;
  kind: ObstacleKind;
  label?: string;
  polygon: PolygonCoords;
  /** Herkunft: vom Kunden gezeichnet oder aus Geodaten vorgeschlagen */
  source: "user" | "suggestion_cadastre" | "suggestion_osm" | "staff";
  /** Vorschläge müssen vom Kunden bestätigt werden */
  confirmed: boolean;
}

export interface Corridor {
  id: string;
  /** Mittellinie des Verbindungskorridors */
  line: LonLat[];
  /** vom Kunden angegebene oder gemessene lichte Breite in m, falls bekannt */
  widthM?: number;
  fromZoneId?: string;
  toZoneId?: string;
}

export interface PlanPoint {
  id: string;
  kind: PointKind;
  position: LonLat;
}

export interface GardenPlan {
  parcels: { id: string; label: string; polygon: PolygonCoords }[];
  zones: MowingZone[];
  obstacles: Obstacle[];
  corridors: Corridor[];
  points: PlanPoint[];
}
