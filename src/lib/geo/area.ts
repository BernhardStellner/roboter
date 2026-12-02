import polygonClipping, { type MultiPolygon as PCMulti, type Polygon as PCPoly } from "polygon-clipping";
import { LocalProjection, centerOf, type LonLat, type XY } from "./projection";
import type { GardenPlan, PolygonCoords } from "./types";

/** Hindernisarten, die nicht von der Mähfläche abgezogen werden (Punkt-/Linienobjekte sind separat). */
const NON_SUBTRACTING = new Set<string>([]);

export interface ZoneAreaResult {
  zoneId: string;
  name: string;
  /** Fläche der gezeichneten Zone ohne Abzüge, m² */
  grossM2: number;
  /** Fläche nach Abzug aller Hindernisse und ohne Überschneidung mit vorherigen Zonen, m² */
  netM2: number;
  /** Umfang der Netto-Fläche inkl. Hinderniskanten (Außen- und Innenringe), m */
  perimeterM: number;
}

export interface AreaResult {
  /** Fläche der vereinigten Grundstücke, m² (null, wenn keine Grundstücke gewählt) */
  parcelM2: number | null;
  /** Vereinigte Netto-Mähfläche aller Zonen, m² – keine Doppelzählung bei Überlappung */
  netMowingM2: number;
  /** Vereinigung aller Zonen ohne Abzug, m² */
  grossMowingM2: number;
  /** tatsächlich abgezogene Hindernisfläche innerhalb der Zonen, m² (Überlappungen nur einmal) */
  obstacleWithinZonesM2: number;
  zones: ZoneAreaResult[];
  /** Summe der Außen- und Innenkanten der Netto-Mähfläche, m */
  perimeterM: number;
  /** Grobe Schätzung Begrenzungskabel, m (siehe estimateBoundaryWire) */
  boundaryWireEstimateM: number;
  /** Summe der Länge aller Verbindungskorridore, m */
  corridorLengthM: number;
  warnings: string[];
}

function toPC(poly: PolygonCoords, proj: LocalProjection): PCPoly {
  return poly.map((ring) => {
    const r = proj.ringToMetric(ring);
    // Auf 1 mm rastern: verhindert numerische Instabilität der Polygon-Verschneidung
    // bei fast kollinearen Kanten (Rundungsrauschen der Projektion), Genauigkeit bleibt weit über Bedarf.
    return r.map((p) => [snap(p[0]), snap(p[1])] as [number, number]);
  });
}

const snap = (v: number) => Math.round(v * 1000) / 1000;

function ringArea(ring: XY[] | [number, number][]): number {
  let a = 0;
  for (let i = 0, n = ring.length; i < n; i++) {
    const [x1, y1] = ring[i];
    const [x2, y2] = ring[(i + 1) % n];
    a += x1 * y2 - x2 * y1;
  }
  return a / 2;
}

function ringLength(ring: [number, number][]): number {
  let l = 0;
  for (let i = 0, n = ring.length; i < n; i++) {
    const [x1, y1] = ring[i];
    const [x2, y2] = ring[(i + 1) % n];
    // polygon-clipping liefert geschlossene Ringe (erster == letzter Punkt) – Länge 0 für das Schlusssegment
    l += Math.hypot(x2 - x1, y2 - y1);
  }
  return l;
}

/** Fläche eines MultiPolygons aus polygon-clipping (Löcher werden abgezogen). */
export function multiArea(mp: PCMulti): number {
  let total = 0;
  for (const poly of mp) {
    poly.forEach((ring, i) => {
      const a = Math.abs(ringArea(ring));
      total += i === 0 ? a : -a;
    });
  }
  return total;
}

export function multiPerimeter(mp: PCMulti): number {
  let total = 0;
  for (const poly of mp) for (const ring of poly) total += ringLength(ring);
  return total;
}

function lineLength(line: LonLat[], proj: LocalProjection): number {
  let l = 0;
  for (let i = 1; i < line.length; i++) {
    const a = proj.toMetric(line[i - 1]);
    const b = proj.toMetric(line[i]);
    l += Math.hypot(b[0] - a[0], b[1] - a[1]);
  }
  return l;
}

/**
 * Geschätzte Begrenzungskabellänge.
 *
 * Annahme (administrierbar): Kabel entlang des Umfangs der Netto-Mähfläche
 * (inkl. Inseln um Hindernisse) plus Zuschlag für Rückführungen/Doppelführung
 * zu Inseln und Reserve. Das ist eine Schätzung für die Kalkulation, kein Verlegeplan.
 */
export function estimateBoundaryWire(perimeterM: number, islandCount: number, opts?: { reserveFactor?: number; perIslandM?: number }): number {
  const reserve = opts?.reserveFactor ?? 1.1;
  const perIsland = opts?.perIslandM ?? 4; // Hin- und Rückführung zur Insel (Annahme)
  return Math.ceil(perimeterM * reserve + islandCount * perIsland);
}

export function computeAreas(plan: GardenPlan): AreaResult {
  const warnings: string[] = [];
  const allPoints: LonLat[] = [];
  for (const z of plan.zones) for (const r of z.polygon) allPoints.push(...r);
  for (const p of plan.parcels) for (const r of p.polygon) allPoints.push(...r);
  if (allPoints.length === 0) {
    return {
      parcelM2: null,
      netMowingM2: 0,
      grossMowingM2: 0,
      obstacleWithinZonesM2: 0,
      zones: [],
      perimeterM: 0,
      boundaryWireEstimateM: 0,
      corridorLengthM: 0,
      warnings: ["Noch keine Mähzone eingezeichnet."],
    };
  }
  const proj = new LocalProjection(centerOf(allPoints));

  // Grundstücke vereinigen
  let parcelM2: number | null = null;
  if (plan.parcels.length > 0) {
    const parcels = plan.parcels.map((p) => toPC(p.polygon, proj));
    parcelM2 = multiArea(polygonClipping.union(parcels[0], ...parcels.slice(1)));
  }

  // Hindernisse vereinigen (Überlappungen werden so nur einmal abgezogen)
  const obstaclePolys = plan.obstacles
    .filter((o) => !NON_SUBTRACTING.has(o.kind))
    .filter((o) => o.confirmed || o.source === "user" || o.source === "staff")
    .map((o) => toPC(o.polygon, proj));
  const obstacleUnion: PCMulti = obstaclePolys.length ? polygonClipping.union(obstaclePolys[0], ...obstaclePolys.slice(1)) : [];

  const unconfirmed = plan.obstacles.filter((o) => !o.confirmed && o.source !== "user" && o.source !== "staff");
  if (unconfirmed.length) warnings.push(`${unconfirmed.length} automatisch vorgeschlagene Fläche(n) noch nicht bestätigt – nicht abgezogen.`);

  // Zonen: jede Zone zählt nur den Teil, der nicht bereits von einer vorherigen Zone abgedeckt ist
  let covered: PCMulti = [];
  const zones: ZoneAreaResult[] = [];
  for (const z of plan.zones) {
    const zp = toPC(z.polygon, proj);
    const gross = multiArea([zp]);
    let net: PCMulti = [zp];
    if (covered.length) {
      const before = multiArea(net);
      net = polygonClipping.difference(net, covered);
      if (before - multiArea(net) > 0.01) warnings.push(`Zone „${z.name}“ überlappt mit einer anderen Zone – Überlappung wird nur einmal gezählt.`);
    }
    if (obstacleUnion.length) net = polygonClipping.difference(net, obstacleUnion);
    zones.push({ zoneId: z.id, name: z.name, grossM2: gross, netM2: multiArea(net), perimeterM: multiPerimeter(net) });
    covered = covered.length ? polygonClipping.union(covered, zp) : [zp];
  }

  const grossMowingM2 = multiArea(covered);
  const netMulti = obstacleUnion.length ? polygonClipping.difference(covered, obstacleUnion) : covered;
  const netMowingM2 = multiArea(netMulti);
  const perimeterM = multiPerimeter(netMulti);
  const islandCount = netMulti.reduce((n, poly) => n + Math.max(0, poly.length - 1), 0);

  if (plan.parcels.length > 0) {
    const parcels = plan.parcels.map((p) => toPC(p.polygon, proj));
    const parcelUnion = polygonClipping.union(parcels[0], ...parcels.slice(1));
    const outside = multiArea(polygonClipping.difference(covered, parcelUnion));
    if (outside > 1) warnings.push(`Ca. ${Math.round(outside)} m² der Mähzonen liegen außerhalb der gewählten Grundstücke.`);
  }

  const corridorLengthM = plan.corridors.reduce((s, c) => s + lineLength(c.line, proj), 0);

  return {
    parcelM2,
    netMowingM2,
    grossMowingM2,
    obstacleWithinZonesM2: grossMowingM2 - netMowingM2,
    zones,
    perimeterM,
    boundaryWireEstimateM: netMowingM2 > 0 ? estimateBoundaryWire(perimeterM, islandCount) : 0,
    corridorLengthM,
    warnings,
  };
}

/** Prüft Polygone auf typische Fehler (zu wenige Punkte, Selbstüberschneidung, Fläche ~0). */
export function validatePolygon(poly: PolygonCoords): string[] {
  const errors: string[] = [];
  if (!poly.length || poly[0].length < 3) return ["Fläche braucht mindestens drei Punkte."];
  const proj = new LocalProjection(centerOf(poly[0]));
  const pc = toPC(poly, proj);
  const area = multiArea([pc]);
  if (area < 0.05) errors.push("Fläche ist praktisch null.");
  // Selbstüberschneidung: Vereinigung mit sich selbst ändert Fläche oder Ringanzahl
  const cleaned = polygonClipping.union([pc]);
  const cleanedArea = multiArea(cleaned);
  if (cleaned.length > 1 || Math.abs(cleanedArea - area) > Math.max(0.01, area * 1e-6)) errors.push("Die Fläche überschneidet sich selbst. Bitte Punkte korrigieren.");
  return errors;
}
