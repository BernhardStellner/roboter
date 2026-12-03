/** Läuft im Browser (statische Seite auf dem World4you-Webspace), früher eine Server-Route. */
import proj4 from "proj4";
import { z } from "zod";
import { erode, rasterizePolygons, type Pt } from "@/lib/detect/raster";
import type { LonLat } from "@/lib/geo/projection";
import { bboxOf } from "@/lib/geo/suggestions";
import type { PolygonCoords } from "@/lib/geo/types";
import { providers } from "@/lib/providers/registry";
import { NO_STORE, providerError } from "./common";
import { assessQuality, medianSmooth, slopePercent, slopeStats, SLOPE_CLASSES } from "@/lib/terrain/slope";


const Coord = z.tuple([z.number().min(9).max(17.5), z.number().min(46).max(49.1)]);
const Poly = z.array(z.array(Coord).min(3).max(5000)).min(1).max(50);
const Body = z.object({
  zones: z.array(Poly).min(1).max(30),
  obstacles: z.array(Poly).max(500).default([]),
});

/**
 * Steigungsanalyse für die fertige Mähfläche (Zonen minus Hindernisse) aus dem BEV-Geländemodell 1 m.
 * Liefert Kennzahlen, Randsteigung (äußerster Meter der Fläche, wichtig für die Herstellerangabe „am Rand“),
 * die steilsten Stellen und die Heatmap. Nichts wird gespeichert.
 */
export async function POST(req: Request) {
  let body: z.infer<typeof Body>;
  try {
    body = Body.parse(await req.json());
  } catch {
    return Response.json({ error: "invalid" }, { status: 400 });
  }
  const zones = body.zones as PolygonCoords[];
  try {
    const dtmR = await providers.elevation().window(bboxOf(zones, 3));
    const dtm = dtmR.data;
    const w = dtm.width, h = dtm.height;
    if (w * h > 250_000) return Response.json({ error: "too_large", message: "Fläche für die Steigungsanalyse zu groß" }, { status: 422 });
    const toGrid = (p: LonLat): Pt => { const [x, y] = proj4("EPSG:4326", "EPSG:3035", p); return [x - dtm.originX, dtm.originY - y]; };
    const toLonLat = ([c, r]: Pt): LonLat => proj4("EPSG:3035", "EPSG:4326", [dtm.originX + c, dtm.originY - r]) as LonLat;

    const zoneMask = rasterizePolygons(zones.map((p) => p.map((ring) => ring.map(toGrid))), w, h);
    const obst = rasterizePolygons((body.obstacles as PolygonCoords[]).map((p) => p.map((ring) => ring.map(toGrid))), w, h);
    const mask = new Uint8Array(w * h);
    for (let k = 0; k < mask.length; k++) mask[k] = zoneMask[k] && !obst[k] ? 1 : 0;

    // geglättet (3×3-Median), damit Mauerkanten und Messausreißer nicht als steile Stellen zählen
    const slopes = medianSmooth(slopePercent(dtm), w, h);
    // Rand: Zellen der Fläche, die beim Erodieren wegfallen (äußerster Meter); dort liegen oft
    // Böschungen, Mauern und Hecken, die der Roboter nicht befährt. Die Gesamtbewertung nutzt
    // daher das Innere der Fläche, sofern es groß genug ist.
    const inner = erode(mask, w, h);
    const edge = new Uint8Array(w * h);
    let innerCount = 0, maskCount = 0;
    for (let k = 0; k < edge.length; k++) {
      edge[k] = mask[k] && !inner[k] ? 1 : 0;
      if (mask[k]) maskCount++;
      if (mask[k] && inner[k]) innerCount++;
    }
    // Kern: 2 m Abstand zum Rand (das 3×3-Fenster der Steigung reicht sonst über den Rand hinaus)
    const core = erode(inner, w, h);
    innerCount = 0;
    for (let k = 0; k < core.length; k++) if (core[k]) innerCount++;
    const stats = slopeStats(dtm, slopes, innerCount >= 50 && innerCount >= maskCount * 0.4 ? core : mask);
    const edgeStats = slopeStats(dtm, slopes, edge);

    const classes = new Uint8Array(w * h).fill(255);
    const steep: { k: number; v: number }[] = [];
    for (let k = 0; k < classes.length; k++) {
      if (!mask[k] || !Number.isFinite(slopes[k])) continue;
      classes[k] = SLOPE_CLASSES.findIndex((c) => slopes[k] >= c.min && slopes[k] < c.max);
      if (slopes[k] >= 25) steep.push({ k, v: slopes[k] });
    }
    // steilste Stellen: höchste Werte, mindestens 5 m auseinander
    steep.sort((a, b) => b.v - a.v);
    const spots: { position: LonLat; percent: number }[] = [];
    for (const s of steep) {
      const r = Math.floor(s.k / w), c = s.k % w;
      if (spots.length >= 5) break;
      if (spots.some((p) => Math.hypot(p.position[0] - c, p.position[1] - r) < 5)) continue;
      spots.push({ position: [c, r], percent: s.v });
    }
    const corners = [toLonLat([0, 0]), toLonLat([w, 0]), toLonLat([w, h]), toLonLat([0, h])];

    return Response.json(
      {
        stats,
        edge: { p95Percent: edgeStats.p95Percent, maxPlausiblePercent: edgeStats.maxPlausiblePercent, sampleCount: edgeStats.sampleCount },
        steepSpots: spots.map((s) => ({ position: toLonLat([s.position[0] + 0.5, s.position[1] + 0.5]), percent: s.percent })),
        quality: assessQuality(dtm.cellSize, stats.sampleCount),
        dataDate: dtmR.dataDate,
        attribution: dtmR.attribution,
        heatmap: { w, h, corners, classes: Buffer.from(classes).toString("base64") },
      },
      { headers: NO_STORE },
    );
  } catch (e) {
    return providerError(e);
  }
}
