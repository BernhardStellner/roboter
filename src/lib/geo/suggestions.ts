import polygonClipping, { type MultiPolygon as PCMulti, type Polygon as PCPoly } from "polygon-clipping";
import { multiArea } from "./area";
import { openRing } from "./edit";
import { LocalProjection, centerOf, type LonLat } from "./projection";
import type { ObstacleKind, PolygonCoords } from "./types";

/** Nutzungsfläche aus dem Kataster (siehe BevDkmLandUseProvider) */
export interface LandUseInput {
  id: string;
  ns: number;
  label: string;
  polygon: PolygonCoords;
}

export interface Suggestion {
  id: string;
  type: "zone" | "obstacle";
  kind?: ObstacleKind;
  label: string;
  /** Begründung für den Kunden */
  reason: string;
  polygon: PolygonCoords;
  areaM2: number;
  status: "open" | "accepted" | "discarded";
}

/** NS-Codes (BEV SHP V2.9, Tabelle 8) */
const NS_BUILDING = 41;
const NS_GARDEN = 52;
const NS_PAVED = new Set([42, 83, 95]);
/** Kleinstflächen (Splitter durch Verschneidung) werden nicht vorgeschlagen */
const MIN_AREA_M2 = 4;

const snap = (v: number) => Math.round(v * 1000) / 1000;

/**
 * Erzeugt Vorschläge aus den Katasternutzungsflächen innerhalb der gewählten Grundstücke:
 *  - Gebäude (NS 41) → Hindernis „Haus“
 *  - befestigte Flächen (NS 42, 83, 95) → Hindernis „Nicht mähen“
 *  - Gärten (NS 52) → Mähzone; gibt es keine, wird das Grundstück ohne Gebäude/befestigte Flächen vorgeschlagen
 *
 * Alles bleibt Vorschlag: Katasterdaten können veraltet sein, Luftbilder sind kein Beweis.
 */
export function buildSuggestions(parcels: PolygonCoords[], landUse: LandUseInput[]): Suggestion[] {
  if (!parcels.length) return [];
  const proj = new LocalProjection(centerOf(parcels.flatMap((p) => p[0])));
  const toPC = (poly: PolygonCoords): PCPoly => poly.map((r) => openRing(r).map((p) => { const [x, y] = proj.toMetric(p); return [snap(x), snap(y)] as [number, number]; }));
  const fromPC = (poly: PCPoly): PolygonCoords => poly.map((r) => openRing(r.map(([x, y]) => proj.toLonLat([x, y]))));

  let parcelUnion: PCMulti;
  try {
    parcelUnion = polygonClipping.union(...(parcels.map(toPC) as [PCPoly, ...PCPoly[]]));
  } catch {
    return [];
  }

  const out: Suggestion[] = [];
  const clipped: { lu: LandUseInput; mp: PCMulti }[] = [];
  for (const lu of landUse) {
    try {
      const mp = polygonClipping.intersection(toPC(lu.polygon), parcelUnion);
      if (multiArea(mp) >= MIN_AREA_M2) clipped.push({ lu, mp });
    } catch {
      /* fehlerhafte Geometrie überspringen */
    }
  }

  const push = (type: Suggestion["type"], lu: LandUseInput, mp: PCMulti, extra: Partial<Suggestion>) => {
    // Löcher werden nicht übernommen: Der Editor bearbeitet nur einfache Polygone, und Gebäude/Flächen
    // innerhalb einer Zone werden ohnehin als eigene Hindernisse von der Mähfläche abgezogen.
    mp = mp.map((poly) => [poly[0]]);
    mp.forEach((poly, i) => {
      const a = multiArea([poly]);
      if (a < MIN_AREA_M2) return;
      out.push({
        id: `${type}:${lu.id}${mp.length > 1 ? `#${i}` : ""}`,
        type,
        label: lu.label,
        reason: `Laut Kataster: ${lu.label}`,
        polygon: fromPC(poly),
        areaM2: a,
        status: "open",
        ...extra,
      });
    });
  };

  for (const { lu, mp } of clipped) {
    if (lu.ns === NS_BUILDING) push("obstacle", lu, mp, { kind: "haus", label: "Gebäude" });
    else if (NS_PAVED.has(lu.ns)) push("obstacle", lu, mp, { kind: "nicht_maehen", label: `Befestigte Fläche (${lu.label})` });
  }

  const gardens = clipped.filter((c) => c.lu.ns === NS_GARDEN);
  if (gardens.length) {
    for (const { lu, mp } of gardens) push("zone", lu, mp, { label: "Garten" });
  } else {
    // Kein „Garten“ im Kataster (z. B. als Wiese/Acker geführt): Grundstück abzüglich Gebäude/befestigter Flächen
    const blockers = clipped.filter((c) => c.lu.ns === NS_BUILDING || NS_PAVED.has(c.lu.ns)).flatMap((c) => c.mp);
    let rest: PCMulti = parcelUnion;
    try {
      if (blockers.length) rest = polygonClipping.difference(parcelUnion, ...blockers);
    } catch {
      /* dann ganzes Grundstück */
    }
    const lu: LandUseInput = { id: "parcel", ns: 0, label: "Grundstück", polygon: [] };
    push("zone", lu, rest, { label: "Grundstück", reason: "Kein Garten im Kataster eingetragen – Grundstück ohne Gebäude und befestigte Flächen" });
  }

  // Größte Flächen zuerst
  return out.sort((a, b) => (a.type === b.type ? b.areaM2 - a.areaM2 : a.type === "zone" ? -1 : 1));
}

/** Bounding-Box (lon/lat) über mehrere Polygone, mit Rand in Metern */
export function bboxOf(polys: PolygonCoords[], marginM = 0): [number, number, number, number] {
  const pts: LonLat[] = polys.flatMap((p) => p[0]);
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const [x, y] of pts) {
    minX = Math.min(minX, x); minY = Math.min(minY, y); maxX = Math.max(maxX, x); maxY = Math.max(maxY, y);
  }
  const dLat = marginM / 111_320;
  const dLon = marginM / (111_320 * Math.cos(((minY + maxY) / 2) * (Math.PI / 180)));
  return [minX - dLon, minY - dLat, maxX + dLon, maxY + dLat];
}
