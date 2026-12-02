"use client";
import type { Map as MLMap } from "maplibre-gl";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  TerraDraw,
  TerraDrawCircleMode,
  TerraDrawFreehandMode,
  TerraDrawLineStringMode,
  TerraDrawPointMode,
  TerraDrawPolygonMode,
  TerraDrawRectangleMode,
  TerraDrawSelectMode,
  type GeoJSONStoreFeatures,
  type HexColor,
  type SnapToCustom,
} from "terra-draw";
import { TerraDrawMapLibreGLAdapter } from "terra-draw-maplibre-gl-adapter";
import { obstacleMeta, pointMeta, ZONE_COLORS, type Shape } from "@/lib/geo/catalog";
import { closeRing, lineLengthM, newId, openRing, removeById } from "@/lib/geo/edit";
import type { LonLat } from "@/lib/geo/projection";
import { findSnap } from "@/lib/geo/snap";
import type { GardenPlan, ObstacleKind, PointKind, PolygonCoords } from "@/lib/geo/types";
import { validatePolygon } from "@/lib/geo/area";

/** Was als Nächstes gezeichnet wird */
export type DrawTarget =
  | { type: "zone" }
  | { type: "obstacle"; kind: ObstacleKind }
  | { type: "corridor" }
  | { type: "point"; kind: PointKind }
  | { type: "measure" };

export interface Measurement {
  id: string;
  line: LonLat[];
  lengthM: number;
}

type PlanUpdater = (fn: (p: GardenPlan) => GardenPlan) => void;

const SNAP_HINT_COLOR = "#ffffff" as HexColor;

/** Terra Draw akzeptiert standardmäßig höchstens 9 Nachkommastellen (≈ 0,1 mm) */
const rp = (c: LonLat): LonLat => [Math.round(c[0] * 1e9) / 1e9, Math.round(c[1] * 1e9) / 1e9];

/** Eigenschaften, mit denen Plan-Objekte in Terra Draw markiert werden */
type Props = { mode: string; plan: "zone" | "obstacle" | "corridor" | "point" | "parcel" | "measure"; color: string; label?: string; suggestion?: boolean };

function featureColor(f: GeoJSONStoreFeatures, fallback: string): HexColor {
  const c = (f.properties as Partial<Props> | undefined)?.color;
  return (typeof c === "string" ? c : fallback) as HexColor;
}

/**
 * Bindet Terra Draw an die MapLibre-Karte. Der React-Zustand (GardenPlan) bleibt die einzige Wahrheit:
 * Terra Draw wird nach jeder Änderung aus dem Plan neu befüllt, Zeichen- und Bearbeitungsergebnisse
 * werden in den Plan zurückgeschrieben (damit greifen Rückgängig/Wiederherstellen und Zwischenspeicher).
 */
export function useDrawEditor(opts: { map: MLMap | null; mapReady: boolean; active: boolean; plan: GardenPlan; updatePlan: PlanUpdater }) {
  const { map, mapReady, active, plan, updatePlan } = opts;
  const td = useRef<TerraDraw | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [target, setTarget] = useState<DrawTarget | null>(null);
  const [shape, setShape] = useState<Shape>("polygon");
  const [measurements, setMeasurements] = useState<Measurement[]>([]);
  const [invalidMsg, setInvalidMsg] = useState<string | null>(null);
  const targetRef = useRef<DrawTarget | null>(null);
  targetRef.current = target;
  const planRef = useRef(plan);
  planRef.current = plan;
  const syncing = useRef(false);

  // Snapping an Kanten von Grundstücken, Hindernissen und Zonen
  const snapToCustom: SnapToCustom = useCallback((event, ctx) => {
    const p = planRef.current;
    const lines: LonLat[][] = [];
    for (const x of p.parcels) for (const r of x.polygon) lines.push(closeRing(r));
    for (const x of p.obstacles) for (const r of x.polygon) lines.push(closeRing(r));
    for (const x of p.zones) {
      if (x.id === ctx.currentId) continue;
      for (const r of x.polygon) lines.push(closeRing(r));
    }
    return findSnap([event.containerX, event.containerY], { lines }, (lng, lat) => ctx.project(lng, lat), (x, y) => ctx.unproject(x, y));
  }, []);

  // Terra Draw einmalig initialisieren
  useEffect(() => {
    if (!map || !mapReady || td.current) return;
    const snapping = { toCustom: snapToCustom, showSnappingPoint: true };
    const polyStyles = {
      fillColor: (f: GeoJSONStoreFeatures) => featureColor(f, "#43a047"),
      fillOpacity: (f: GeoJSONStoreFeatures) => ((f.properties as Partial<Props>)?.plan === "parcel" ? 0.04 : (f.properties as Partial<Props>)?.suggestion ? 0.25 : 0.45),
      outlineColor: (f: GeoJSONStoreFeatures) => ((f.properties as Partial<Props>)?.plan === "parcel" ? ("#ffffff" as HexColor) : featureColor(f, "#43a047")),
      outlineWidth: (f: GeoJSONStoreFeatures) => ((f.properties as Partial<Props>)?.plan === "parcel" ? 2.5 : 2),
      snappingPointColor: SNAP_HINT_COLOR,
      snappingPointWidth: 6,
    };
    const draw = new TerraDraw({
      adapter: new TerraDrawMapLibreGLAdapter({ map }),
      idStrategy: { isValidId: (id) => typeof id === "string" && id.length > 0, getId: () => newId() },
      modes: [
        new TerraDrawPolygonMode({ snapping, styles: polyStyles }),
        new TerraDrawRectangleMode({ styles: { fillColor: "#43a047", fillOpacity: 0.4, outlineColor: "#43a047", outlineWidth: 2 } }),
        new TerraDrawCircleMode({ styles: { fillColor: "#1b5e20", fillOpacity: 0.4, outlineColor: "#1b5e20", outlineWidth: 2 } }),
        new TerraDrawFreehandMode({ styles: { fillColor: "#43a047", fillOpacity: 0.4, outlineColor: "#43a047", outlineWidth: 2 } }),
        new TerraDrawLineStringMode({
          snapping,
          styles: {
            lineStringColor: (f: GeoJSONStoreFeatures) => featureColor(f, "#ef7e1a"),
            lineStringWidth: (f: GeoJSONStoreFeatures) => ((f.properties as Partial<Props>)?.plan === "corridor" ? 6 : 3),
          },
        }),
        new TerraDrawPointMode({
          styles: { pointColor: (f: GeoJSONStoreFeatures) => featureColor(f, "#ef7e1a"), pointWidth: 9, pointOutlineColor: "#ffffff", pointOutlineWidth: 2 },
        }),
        new TerraDrawSelectMode({
          flags: {
            polygon: { feature: { draggable: true, coordinates: { draggable: true, midpoints: true, deletable: true, snappable: { toCustom: snapToCustom } } } },
            linestring: { feature: { draggable: true, coordinates: { draggable: true, midpoints: true, deletable: true, snappable: { toCustom: snapToCustom } } } },
            point: { feature: { draggable: true } },
          },
          styles: {
            selectedPolygonColor: "#ef7e1a",
            selectedPolygonFillOpacity: 0.35,
            selectedPolygonOutlineColor: "#ef7e1a",
            selectedPolygonOutlineWidth: 3,
            selectedLineStringColor: "#ef7e1a",
            selectionPointColor: "#ffffff",
            selectionPointOutlineColor: "#ef7e1a",
            selectionPointWidth: 6,
            midPointColor: "#ef7e1a",
          },
        }),
      ],
    });
    draw.start();
    td.current = draw;

    draw.on("select", (id) => setSelectedId(String(id)));
    draw.on("deselect", () => setSelectedId(null));

    draw.on("finish", (id, ctx) => {
      if (syncing.current) return;
      const f = draw.getSnapshotFeature(id);
      if (!f) return;
      const sid = String(id);
      // Neu gezeichnet
      if (ctx.action === "draw") {
        draw.removeFeatures([id]);
        const t = targetRef.current;
        if (!t) return;
        const g = f.geometry;
        if (t.type === "measure" && g.type === "LineString") {
          const line = g.coordinates as LonLat[];
          setMeasurements((m) => [...m, { id: sid, line, lengthM: lineLengthM(line) }]);
          return;
        }
        if (t.type === "corridor" && g.type === "LineString") {
          updatePlan((p) => ({ ...p, corridors: [...p.corridors, { id: sid, line: g.coordinates as LonLat[] }] }));
        } else if (t.type === "point" && g.type === "Point") {
          updatePlan((p) => ({ ...p, points: [...p.points, { id: sid, kind: t.kind, position: g.coordinates as LonLat }] }));
        } else if (g.type === "Polygon") {
          const polygon: PolygonCoords = (g.coordinates as LonLat[][]).map(openRing);
          const errs = validatePolygon(polygon);
          if (errs.length) {
            setInvalidMsg(errs[0]);
            return;
          }
          if (t.type === "zone") {
            updatePlan((p) => ({
              ...p,
              zones: [...p.zones, { id: sid, name: `Zone ${p.zones.length + 1}`, color: ZONE_COLORS[p.zones.length % ZONE_COLORS.length], polygon }],
            }));
          } else if (t.type === "obstacle") {
            updatePlan((p) => ({ ...p, obstacles: [...p.obstacles, { id: sid, kind: t.kind, polygon, source: "user", confirmed: true }] }));
          }
        }
        setInvalidMsg(null);
        setTarget(null);
        setSelectedId(sid);
        return;
      }
      // Bearbeitet (Punkte gezogen, verschoben, eingefügt)
      const g = f.geometry;
      if (g.type === "Polygon") {
        const polygon: PolygonCoords = (g.coordinates as LonLat[][]).map(openRing);
        const errs = validatePolygon(polygon);
        if (errs.length) {
          setInvalidMsg(errs[0]);
          // Änderung verwerfen: Terra Draw aus dem Plan neu befüllen
          syncFromPlan();
          return;
        }
        setInvalidMsg(null);
        updatePlan((p) => ({
          ...p,
          parcels: p.parcels.map((x) => (x.id === sid ? { ...x, polygon, label: x.label.endsWith("(korrigiert)") ? x.label : `${x.label} (korrigiert)` } : x)),
          zones: p.zones.map((x) => (x.id === sid ? { ...x, polygon } : x)),
          obstacles: p.obstacles.map((x) => (x.id === sid ? { ...x, polygon } : x)),
        }));
      } else if (g.type === "LineString") {
        const line = g.coordinates as LonLat[];
        if ((f.properties as Partial<Props>).plan === "measure") {
          setMeasurements((m) => m.map((x) => (x.id === sid ? { ...x, line, lengthM: lineLengthM(line) } : x)));
        } else updatePlan((p) => ({ ...p, corridors: p.corridors.map((x) => (x.id === sid ? { ...x, line } : x)) }));
      } else if (g.type === "Point") {
        updatePlan((p) => ({ ...p, points: p.points.map((x) => (x.id === sid ? { ...x, position: g.coordinates as LonLat } : x)) }));
      }
    });

    // Löschen per Entf-Taste im Auswahlmodus
    draw.on("change", (ids, type, ctx) => {
      if (syncing.current || type !== "delete" || (ctx && "origin" in ctx && ctx.origin === "api")) return;
      for (const id of ids) {
        updatePlan((p) => removeById(p, String(id)));
        setMeasurements((m) => m.filter((x) => x.id !== String(id)));
      }
    });

    return () => {
      draw.stop();
      td.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, mapReady]);

  const buildFeatures = useCallback((): GeoJSONStoreFeatures[] => {
    const p = planRef.current;
    const poly = (id: string, coords: PolygonCoords, props: Props): GeoJSONStoreFeatures => ({
      id,
      type: "Feature",
      // Terra Draw unterstützt keine Löcher: nur den Außenring bearbeiten
      geometry: { type: "Polygon", coordinates: [closeRing(coords[0].map(rp))] },
      properties: props,
    });
    const out: GeoJSONStoreFeatures[] = [];
    for (const x of p.parcels) out.push(poly(x.id, x.polygon, { mode: "polygon", plan: "parcel", color: "#ffffff", label: x.label }));
    for (const x of p.zones) out.push(poly(x.id, x.polygon, { mode: "polygon", plan: "zone", color: x.color, label: x.name }));
    for (const x of p.obstacles)
      out.push(poly(x.id, x.polygon, { mode: "polygon", plan: "obstacle", color: obstacleMeta(x.kind).color, label: obstacleMeta(x.kind).label, suggestion: !x.confirmed }));
    for (const x of p.corridors) out.push({ id: x.id, type: "Feature", geometry: { type: "LineString", coordinates: x.line.map(rp) }, properties: { mode: "linestring", plan: "corridor", color: "#ff7043" } });
    for (const x of p.points) out.push({ id: x.id, type: "Feature", geometry: { type: "Point", coordinates: rp(x.position) }, properties: { mode: "point", plan: "point", color: pointMeta(x.kind).color } });
    return out;
  }, []);

  const syncFromPlan = useCallback(() => {
    const draw = td.current;
    if (!draw) return;
    syncing.current = true;
    try {
      draw.clear();
      if (active) {
        const feats = buildFeatures();
        const results = draw.addFeatures(feats);
        const bad = results.filter((r) => !r.valid);
        if (bad.length) console.warn("Terra Draw: ungültige Objekte nicht angezeigt", JSON.stringify(bad.map((b) => [b.id, b.reason])));
        for (const m of measurements) {
          draw.addFeatures([{ id: m.id, type: "Feature", geometry: { type: "LineString", coordinates: m.line.map(rp) }, properties: { mode: "linestring", plan: "measure", color: "#ef7e1a" } }]);
        }
        if (selectedId && draw.getSnapshotFeature(selectedId) && draw.getMode() === "select") {
          try {
            draw.selectFeature(selectedId);
          } catch {
            /* Auswahl nicht möglich (z. B. während des Zeichnens) */
          }
        }
      }
    } finally {
      syncing.current = false;
    }
  }, [active, buildFeatures, measurements, selectedId]);

  // Modus nach Werkzeug
  useEffect(() => {
    const draw = td.current;
    if (!draw) return;
    if (!active) {
      draw.setMode("select");
      return;
    }
    if (!target) draw.setMode("select");
    else if (target.type === "corridor" || target.type === "measure") draw.setMode("linestring");
    else if (target.type === "point") draw.setMode("point");
    else draw.setMode(shape);
  }, [target, shape, active, mapReady]);

  // Plan → Terra Draw (nach dem Moduswechsel, damit die Auswahl im Auswahlmodus gesetzt werden kann)
  useEffect(() => {
    syncFromPlan();
    // selectedId absichtlich nicht als Auslöser
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plan, active, measurements, mapReady]);

  const startDrawing = (t: DrawTarget, s?: Shape) => {
    setInvalidMsg(null);
    if (s) setShape(s);
    setTarget(t);
  };

  const cancelDrawing = () => setTarget(null);

  /** Objekt aus der Liste heraus auswählen */
  const select = (id: string) => {
    setTarget(null);
    setSelectedId(id);
    const draw = td.current;
    if (!draw) return;
    try {
      draw.setMode("select");
      if (draw.getSnapshotFeature(id)) draw.selectFeature(id);
    } catch {
      /* ignorieren */
    }
  };

  const deselect = () => {
    if (selectedId) td.current?.deselectFeature(selectedId);
    setSelectedId(null);
  };

  return {
    selectedId,
    setSelectedId,
    select,
    target,
    shape,
    setShape,
    startDrawing,
    cancelDrawing,
    deselect,
    measurements,
    clearMeasurements: () => setMeasurements([]),
    invalidMsg,
  };
}
