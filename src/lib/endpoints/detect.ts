/** Läuft im Browser (statische Seite auf dem World4you-Webspace), früher eine Server-Route. */
import proj4 from "proj4";
import { z } from "zod";
import { detect, lawnRings, type DetectedObject, type LawnBasis } from "@/lib/detect/classify";
import { rasterizePolygons, type Pt } from "@/lib/detect/raster";
import type { LonLat } from "@/lib/geo/projection";
import { bboxOf, circlePolygon, clipToParcels, type Suggestion } from "@/lib/geo/suggestions";
import type { ObstacleKind, PolygonCoords } from "@/lib/geo/types";
import { sampleColors } from "@/lib/providers/ortho-sampler";
import { providers } from "@/lib/providers/registry";
import { NO_STORE, providerError } from "./common";
import { assessQuality, slopePercent, slopeStats, SLOPE_CLASSES } from "@/lib/terrain/slope";


/** letzte Erkennung (nur im Browser-Speicher), damit der Empfindlichkeitsschieber ohne neues Laden rechnen kann */
let lastLawn: { basis: LawnBasis; toLonLat: (p: Pt) => LonLat; parcels: PolygonCoords[] } | null = null;

/** Rasenflächen für eine Empfindlichkeit 0–1 aus der letzten Erkennung (null = keine Erkennung vorhanden) */
export function lawnPolygonsFor(sensitivity: number): PolygonCoords[] | null {
  if (!lastLawn) return null;
  const { basis, toLonLat, parcels } = lastLawn;
  const polys = lawnRings(basis, sensitivity).map((r): PolygonCoords => [r.map(toLonLat)]);
  return clipToParcels(parcels, polys, 1).flatMap((c) => c.filter((x) => x.areaM2 >= 12).map((x) => x.polygon));
}

const Coord = z.tuple([z.number().min(9).max(17.5), z.number().min(46).max(49.1)]);
const Body = z.object({
  /** Grundstücke (je Polygon: Ringe aus [lon, lat]) */
  parcels: z.array(z.array(z.array(Coord).min(3).max(5000)).min(1).max(20)).min(1).max(10),
});

/**
 * Automatische Erkennung für die gewählten Grundstücke. Kombiniert:
 *  - BEV ALS Oberflächen- minus Geländemodell (Objekthöhe) → Gebäude, Bäume, Hecken, Sträucher
 *  - basemap.at-Orthofoto (Grünanteil) → Rasen
 *  - Kataster-Gebäude (DKM) → saubere Gebäudeumrisse
 * Ergebnis sind Vorschläge; nichts wird gespeichert.
 */
export async function POST(req: Request) {
  let body: z.infer<typeof Body>;
  try {
    body = Body.parse(await req.json());
  } catch {
    return Response.json({ error: "invalid" }, { status: 400 });
  }
  const parcels = body.parcels as PolygonCoords[];
  const bbox = bboxOf(parcels, 4);

  try {
    const center: LonLat = [(bbox[0] + bbox[2]) / 2, (bbox[1] + bbox[3]) / 2];
    const [dtmR, dsmR, luR] = await Promise.all([
      providers.elevation().window(bbox),
      // Oberflächenmodell optional: ohne es wird nur über Kataster und Luftbildfarbe erkannt
      providers.surface().window(bbox).catch(() => null),
      providers.landUse().areasAround(center, 160).catch(() => null),
    ]);
    const dtm = dtmR.data;
    const dsm = dsmR?.data ?? dtm;
    if (dtm.width !== dsm.width || dtm.height !== dsm.height || dtm.width * dtm.height > 250_000) {
      return Response.json({ error: "too_large", message: "Grundstück für die automatische Erkennung zu groß" }, { status: 422 });
    }
    const w = dtm.width, h = dtm.height;
    // Raster (Spalte, Zeile) ↔ EPSG:3035 ↔ WGS84
    const toGrid = (p: LonLat): Pt => { const [x, y] = proj4("EPSG:4326", "EPSG:3035", p); return [x - dtm.originX, dtm.originY - y]; };
    const toLonLat = ([c, r]: Pt): LonLat => proj4("EPSG:3035", "EPSG:4326", [dtm.originX + c, dtm.originY - r]) as LonLat;

    const parcel = rasterizePolygons(parcels.map((p) => p.map((ring) => ring.map(toGrid))), w, h);
    const cadBuildings = (luR?.data ?? []).filter((a) => a.ns === 41);
    const cadastreBuilding = rasterizePolygons(cadBuildings.map((b) => b.polygon.map((ring) => ring.map(toGrid))), w, h);

    const centers: LonLat[] = [];
    for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) centers.push(toLonLat([c + 0.5, r + 0.5]));
    const rgb = await sampleColors(centers);

    const res = detect({ w, h, dtm: dtm.values as Float32Array, dsm: dsm.values as Float32Array, rgb, parcel, cadastreBuilding });
    lastLawn = { basis: res.lawnBasis, toLonLat, parcels };

    // Vorschläge bauen
    const raw: { sg: Omit<Suggestion, "polygon" | "areaM2" | "id" | "status">; polygon: PolygonCoords; key: string }[] = [];
    const ring = (o: DetectedObject): PolygonCoords => [o.ring.map(toLonLat)];
    const f0 = (v: number) => new Intl.NumberFormat("de-AT", { maximumFractionDigits: 0 }).format(v);
    const f1 = (v: number) => new Intl.NumberFormat("de-AT", { maximumFractionDigits: 1 }).format(v);

    // Kataster-Gebäude: saubere Umrisse, mit Höhenmodell bestätigt oder nicht
    cadBuildings.forEach((b, i) => {
      const m = rasterizePolygons([b.polygon.map((rg) => rg.map(toGrid))], w, h);
      let n = 0, high = 0;
      for (let k = 0; k < m.length; k++) if (m[k] && parcel[k]) { n++; if (res.ndsm[k] >= 2) high++; }
      if (n < 3) return;
      const confirmed = high / n >= 0.5;
      raw.push({
        key: `cad:${b.id}:${i}`,
        polygon: b.polygon,
        sg: {
          type: "obstacle",
          kind: "haus",
          label: "Gebäude",
          reason: confirmed ? "Kataster und Höhenmodell stimmen überein" : "Nur im Kataster eingetragen, im Höhenmodell kaum erhöht – bitte prüfen",
          confidence: confirmed ? "hoch" : "niedrig",
        },
      });
    });

    res.objects.forEach((o, i) => {
      const key = `det:${o.kind}:${i}`;
      const kinds: Record<Exclude<DetectedObject["kind"], "lawn">, { kind: ObstacleKind; label: string }> = {
        building: { kind: "haus", label: "Gebäude" },
        outbuilding: { kind: "gartenhaus", label: "Nebengebäude oder Überdachung" },
        tree: { kind: "baum", label: "Baum" },
        hedge: { kind: "hecke", label: "Hecke" },
        shrub: { kind: "sonstiges", label: "Strauch oder Beet" },
        pool: { kind: "pool", label: "Pool oder Teich" },
        paved: { kind: "nicht_maehen", label: "Befestigte Fläche (Einfahrt, Weg, Terrasse)" },
        soil: { kind: "gemuesebeet", label: "Beet oder offener Boden" },
      };
      if (o.kind === "lawn") {
        raw.push({ key, polygon: ring(o), sg: { type: "zone", label: "Rasenfläche", reason: "Luftbild grün und Höhenmodell bodeneben", confidence: "mittel" } });
        return;
      }
      if ((o.kind === "building" || o.kind === "outbuilding") && o.cadastreShare >= 0.5) return; // bereits als Kataster-Gebäude
      if (o.kind === "tree") {
        const top = toLonLat(o.top!);
        raw.push({
          key,
          polygon: circlePolygon(top, 0.75, 12),
          sg: {
            type: "obstacle",
            kind: "baum",
            label: `Baum (Krone ca. ${f0(o.crownRadiusM! * 2)} m, ${f0(o.maxHeightM)} m hoch)`,
            reason: "Im Höhenmodell erkannt; als Hindernis wird nur der Stammbereich vorgeschlagen, unter der Krone kann gemäht werden",
            confidence: "mittel",
          },
        });
        return;
      }
      const k = kinds[o.kind];
      raw.push({
        key,
        polygon: ring(o),
        sg: {
          type: "obstacle",
          kind: k.kind,
          label: k.label,
          reason:
            o.kind === "pool" ? "Im Luftbild blau" : o.kind === "paved" ? "Im Luftbild grau, bodeneben" : o.kind === "soil" ? "Im Luftbild braun, bodeneben" : `Im Höhenmodell erkannt (ca. ${f1(o.meanHeightM)} m hoch)${o.kind === "building" ? ", nicht im Kataster" : ""}`,
          confidence: o.kind === "shrub" || o.kind === "soil" ? "niedrig" : "mittel",
        },
      });
    });

    const clipped = clipToParcels(parcels, raw.map((r) => r.polygon), 1);
    const suggestions: Suggestion[] = [];
    raw.forEach((r, i) =>
      clipped[i].forEach((c, j) => {
        if (r.sg.type === "zone" && c.areaM2 < 12) return;
        suggestions.push({ ...r.sg, id: `${r.key}${j ? `#${j}` : ""}`, polygon: c.polygon, areaM2: c.areaM2, status: "open" });
      }),
    );
    suggestions.sort((a, b) => (a.type === b.type ? b.areaM2 - a.areaM2 : a.type === "zone" ? -1 : 1));

    // Gelände: Steigung auf der Rasenfläche (sonst Grundstück)
    const slopes = slopePercent(dtm);
    let lawnCount = 0;
    for (let k = 0; k < res.lawnMask.length; k++) lawnCount += res.lawnMask[k];
    const mask = lawnCount >= 20 ? res.lawnMask : parcel;
    const stats = slopeStats(dtm, slopes, mask);
    // Steigungsklassen als Heatmap (255 = keine Daten / außerhalb)
    const classes = new Uint8Array(w * h).fill(255);
    for (let k = 0; k < classes.length; k++) {
      if (!parcel[k] || !Number.isFinite(slopes[k])) continue;
      classes[k] = SLOPE_CLASSES.findIndex((c) => slopes[k] >= c.min && slopes[k] < c.max);
    }
    const corners = [toLonLat([0, 0]), toLonLat([w, 0]), toLonLat([w, h]), toLonLat([0, h])];

    return Response.json(
      {
        suggestions,
        terrain: {
          stats,
          quality: assessQuality(dtm.cellSize, stats.sampleCount),
          dataDate: dtmR.dataDate,
          basis: lawnCount >= 20 ? "lawn" : "parcel",
          attribution: dtmR.attribution,
        },
        heatmap: { w, h, corners, classes: Buffer.from(classes).toString("base64") },
        ...(process.env.NODE_ENV !== "production" && new URL(req.url).searchParams.has("debug")
          ? { debug: { ndsm: Buffer.from(res.ndsm.buffer).toString("base64"), r: Buffer.from(rgb.r.buffer).toString("base64"), g: Buffer.from(rgb.g.buffer).toString("base64"), b: Buffer.from(rgb.b.buffer).toString("base64"), parcel: Buffer.from(parcel).toString("base64"), lawn: Buffer.from(res.lawnMask).toString("base64") } }
          : {}),
        surfaceModel: Boolean(dsmR),
        attribution: [dtmR.attribution, dsmR?.attribution, { text: "Luftbild: basemap.at", url: "https://basemap.at", license: "CC BY 4.0" }, luR?.attribution].filter(Boolean),
      },
      { headers: NO_STORE },
    );
  } catch (e) {
    return providerError(e);
  }
}
