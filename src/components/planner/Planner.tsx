"use client";
import BrandLogo from "@/components/BrandLogo";
import { LegalLinks } from "@/components/legal/SiteFooter";
import { apiFetch } from "@/lib/local-api";
import maplibregl, { type GeoJSONSource, type Map as MLMap } from "maplibre-gl";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { basemapProvider } from "@/lib/providers/basemap";
import { computeAreas } from "@/lib/geo/area";
import type { LonLat } from "@/lib/geo/projection";
import { obstacleMeta, pointMeta } from "@/lib/geo/catalog";
import { closeRing } from "@/lib/geo/edit";
import type { GardenPlan } from "@/lib/geo/types";
import Link from "next/link";
import AddressSearch from "./AddressSearch";
import AnalysisPanel, { analysisKey, type SlopeHeatmap } from "./AnalysisPanel";
import { SLOPE_CLASSES } from "@/lib/terrain/slope";
import { hint, targetLabel } from "./AreasPanel";
import SlopePanel, { slopeKey } from "./SlopePanel";
import { hideTerrain3D, setTerrainExaggeration, showTerrain3D } from "@/lib/terrain/terrain3d";
import PaintPanel, { PaintToolbar } from "./PaintPanel";
import { usePaintEditor, type PaintTool } from "./usePaintEditor";
import { createGrid, encodeRLE, fillPolygons, MOW, NO_MOW, NONE, vectorize, type PaintGrid } from "@/lib/paint/mask";
import { bboxOf } from "@/lib/geo/suggestions";
import { lawnPolygonsFor } from "@/lib/endpoints/detect";
import { ZONE_COLORS } from "@/lib/geo/catalog";
import { LocalProjection } from "@/lib/geo/projection";
import RecommendationPanel from "./RecommendationPanel";
import { BRAND_LOGOS } from "@/lib/products/images";
import InquiryPanel from "./InquiryPanel";
import PointCloud from "./PointCloud";
import { useDrawEditor } from "./useDrawEditor";
import { MANUFACTURERS, usePlanState, type PlanState } from "./usePlanState";

const STEPS = ["Standort", "Flächen", "Analyse", "Hersteller", "Empfehlung", "Anfrage"];
const STEP_AREAS = 1;
const STEP_SLOPE = 2;
const STEP_MANUFACTURER = 3;
const STEP_RECOMMEND = 4;
const EMPTY_FC = { type: "FeatureCollection" as const, features: [] };

/** Plan als GeoJSON für die reine Anzeige (außerhalb des Editors) */
function planToGeoJSON(plan: GardenPlan): GeoJSON.FeatureCollection {
  const features: GeoJSON.Feature[] = [];
  const poly = (coords: LonLat[][]) => ({ type: "Polygon" as const, coordinates: coords.map(closeRing) });
  for (const z of plan.zones) features.push({ type: "Feature", properties: { t: "zone", color: z.color }, geometry: poly(z.polygon) });
  for (const o of plan.obstacles) features.push({ type: "Feature", properties: { t: "obstacle", color: obstacleMeta(o.kind).color }, geometry: poly(o.polygon) });
  for (const c of plan.corridors) features.push({ type: "Feature", properties: { t: "corridor", color: "#ff7043" }, geometry: { type: "LineString", coordinates: c.line } });
  for (const p of plan.points) features.push({ type: "Feature", properties: { t: "point", color: pointMeta(p.kind).color }, geometry: { type: "Point", coordinates: p.position } });
  return { type: "FeatureCollection", features };
}
const WALDVIERTEL: LonLat = [15.2771, 48.8179];
const m2 = (v: number) => new Intl.NumberFormat("de-AT", { maximumFractionDigits: 0 }).format(v) + " m²";

type ParcelFetch = "idle" | "loading" | "error" | "none";

export default function Planner() {
  const { state, update, set, undo, redo, canUndo, canRedo, reset, loaded } = usePlanState();
  const mapEl = useRef<HTMLDivElement>(null);
  const map = useRef<MLMap | null>(null);
  const [mapReady, setMapReady] = useState(false);
  const [base, setBase] = useState<"ortho" | "street">("ortho");
  const [labels, setLabels] = useState(true);
  const [showSlope, setShowSlope] = useState(false);
  const [parcelStatus, setParcelStatus] = useState<ParcelFetch>("idle");
  const [sheetOpen, setSheetOpen] = useState(true);
  /** Vorschläge, die gerade geprüft werden (animiert hervorgehoben) */
  const [focusIds, setFocusIds] = useState<string[]>([]);
  const [paintTool, setPaintTool] = useState<PaintTool>("mow");
  const [paintSize, setPaintSize] = useState(28);
  const [paintBusy, setPaintBusy] = useState(false);
  const [slopeBusy, setSlopeBusy] = useState(false);
  /** 3D-Gelände: aus, lädt, an (mit Überhöhung) oder Fehler */
  const [view3d, setView3d] = useState<{ on: boolean; busy: boolean; reliefM?: number; exag: number; error?: boolean }>({ on: false, busy: false, exag: 1 });
  const stateRef = useRef<PlanState>(state);
  stateRef.current = state;

  const areas = useMemo(() => computeAreas(state.plan), [state.plan]);

  // Karte initialisieren
  useEffect(() => {
    if (!mapEl.current || map.current) return;
    const t = basemapProvider.tiles();
    const attribution = `<a href="${t.attribution.url}" target="_blank" rel="noopener">${t.attribution.text}</a> · Kataster: <a href="https://www.bev.gv.at" target="_blank" rel="noopener">BEV</a> (CC BY 4.0)`;
    const m = new maplibregl.Map({
      container: mapEl.current,
      center: WALDVIERTEL,
      zoom: 10,
      maxZoom: 21,
      attributionControl: false,
      // nötig, um für das PDF ein Bild der Karte zu erzeugen
      canvasContextAttributes: { preserveDrawingBuffer: true },
      style: {
        version: 8,
        sources: {
          ortho: { type: "raster", tiles: [t.ortho], tileSize: 256, maxzoom: t.maxZoom, attribution },
          street: { type: "raster", tiles: [t.street], tileSize: 256, maxzoom: t.maxZoom, attribution },
          overlay: { type: "raster", tiles: [t.overlay], tileSize: 256, maxzoom: t.maxZoom },
          parcels: { type: "geojson", data: { type: "FeatureCollection", features: [] } },
          address: { type: "geojson", data: { type: "FeatureCollection", features: [] } },
          plan: { type: "geojson", data: EMPTY_FC },
          suggestions: { type: "geojson", data: EMPTY_FC },
          focus: { type: "geojson", data: EMPTY_FC },
          spot: { type: "geojson", data: EMPTY_FC },
        },
        layers: [
          { id: "street", type: "raster", source: "street", layout: { visibility: "none" } },
          { id: "ortho", type: "raster", source: "ortho" },
          { id: "overlay", type: "raster", source: "overlay" },
          { id: "parcels-fill", type: "fill", source: "parcels", paint: { "fill-color": "#4f9a3a", "fill-opacity": 0.18 } },
          { id: "parcels-line", type: "line", source: "parcels", paint: { "line-color": "#ffffff", "line-width": 2.5, "line-dasharray": [2, 1] } },
          { id: "plan-fill", type: "fill", source: "plan", filter: ["==", ["geometry-type"], "Polygon"], paint: { "fill-color": ["get", "color"], "fill-opacity": 0.4 } },
          { id: "plan-line", type: "line", source: "plan", filter: ["==", ["geometry-type"], "Polygon"], paint: { "line-color": ["get", "color"], "line-width": 2 } },
          { id: "plan-corridor", type: "line", source: "plan", filter: ["==", ["geometry-type"], "LineString"], paint: { "line-color": ["get", "color"], "line-width": 5 } },
          { id: "plan-point", type: "circle", source: "plan", filter: ["==", ["geometry-type"], "Point"], paint: { "circle-radius": 7, "circle-color": ["get", "color"], "circle-stroke-color": "#fff", "circle-stroke-width": 2 } },
          { id: "sugg-fill", type: "fill", source: "suggestions", paint: { "fill-color": ["get", "color"], "fill-opacity": 0.22 } },
          { id: "sugg-line", type: "line", source: "suggestions", paint: { "line-color": ["get", "color"], "line-width": 2.5, "line-dasharray": [1.5, 1.5] } },
          { id: "focus-fill", type: "fill", source: "focus", paint: { "fill-color": ["get", "color"], "fill-opacity": 0.35 } },
          { id: "focus-halo", type: "line", source: "focus", paint: { "line-color": "#ffffff", "line-width": 7, "line-opacity": 0.9 } },
          { id: "focus-line", type: "line", source: "focus", paint: { "line-color": "#ef7e1a", "line-width": 4, "line-dasharray": [2, 2] } },
          { id: "spot-pt", type: "circle", source: "spot", paint: { "circle-radius": 14, "circle-color": "rgba(0,0,0,0)", "circle-stroke-color": "#ef7e1a", "circle-stroke-width": 4 } },
          { id: "address-pt", type: "circle", source: "address", paint: { "circle-radius": 7, "circle-color": "#ef7e1a", "circle-stroke-color": "#fff", "circle-stroke-width": 2 } },
        ],
      },
    });
    m.addControl(new maplibregl.AttributionControl({ compact: true }), "bottom-left");
    m.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
    m.addControl(new maplibregl.ScaleControl({ unit: "metric" }), "bottom-right");
    m.on("load", () => setMapReady(true));
    map.current = m;
    return () => {
      m.remove();
      map.current = null;
    };
  }, []);

  // Grundlage umschalten
  useEffect(() => {
    const m = map.current;
    if (!m || !mapReady) return;
    m.setLayoutProperty("ortho", "visibility", base === "ortho" ? "visible" : "none");
    m.setLayoutProperty("street", "visibility", base === "street" ? "visible" : "none");
    m.setLayoutProperty("overlay", "visibility", base === "ortho" && labels ? "visible" : "none");
  }, [base, labels, mapReady]);

  // Grundstücke und Adresse darstellen
  useEffect(() => {
    const m = map.current;
    if (!m || !mapReady) return;
    (m.getSource("parcels") as GeoJSONSource).setData({
      type: "FeatureCollection",
      features: state.plan.parcels.map((p) => ({ type: "Feature", properties: { id: p.id, label: p.label }, geometry: { type: "Polygon", coordinates: p.polygon } })),
    });
    (m.getSource("address") as GeoJSONSource).setData({
      type: "FeatureCollection",
      features: state.address ? [{ type: "Feature", properties: {}, geometry: { type: "Point", coordinates: state.address.position } }] : [],
    });
  }, [state.plan.parcels, state.address, mapReady]);

  // Plan und offene Vorschläge darstellen; im Schritt "Flächen" übernimmt der Editor die Darstellung
  useEffect(() => {
    const m = map.current;
    if (!m || !mapReady) return;
    const editing = state.step === STEP_AREAS;
    (m.getSource("plan") as GeoJSONSource).setData(editing ? EMPTY_FC : planToGeoJSON(state.plan));
    const a = null as PlanState["analysis"]; // Vorschläge werden direkt ins Malraster übernommen
    (m.getSource("suggestions") as GeoJSONSource).setData({
      type: "FeatureCollection",
      features: (a?.suggestions ?? [])
        .filter((sg) => sg.status === "open")
        .map((sg) => ({
          type: "Feature",
          properties: { color: sg.type === "zone" ? "#7cb342" : obstacleMeta(sg.kind ?? "sonstiges").color },
          geometry: { type: "Polygon", coordinates: sg.polygon.map(closeRing) },
        })),
    });
    // beim Malen nur die Grundstücksgrenze zeigen
    m.setLayoutProperty("parcels-fill", "visibility", editing ? "none" : "visible");
    m.setLayoutProperty("parcels-line", "visibility", "visible");
  }, [state, mapReady]);

  // Prüfmodus: aktuellen Vorschlag animiert hervorheben und hinzoomen
  const focusKey = state.step === STEP_AREAS && state.areasPhase === "check" ? focusIds.join("|") : "";
  useEffect(() => {
    const m = map.current;
    if (!m || !mapReady) return;
    const all = state.analysis?.suggestions ?? [];
    const items = focusKey ? all.filter((sg) => focusIds.includes(sg.id)) : [];
    (m.getSource("focus") as GeoJSONSource).setData({
      type: "FeatureCollection",
      features: items.map((sg) => ({
        type: "Feature",
        properties: { color: sg.type === "zone" ? "#7cb342" : obstacleMeta(sg.kind ?? "sonstiges").color },
        geometry: { type: "Polygon", coordinates: sg.polygon.map(closeRing) },
      })),
    });
    // andere offene Vorschläge abdunkeln, solange einer geprüft wird
    m.setPaintProperty("sugg-fill", "fill-opacity", items.length ? 0.06 : 0.22);
    m.setPaintProperty("sugg-line", "line-opacity", items.length ? 0.35 : 1);
    if (!items.length) return;
    const pts = items.flatMap((sg) => sg.polygon[0]);
    const lons = pts.map((p) => p[0]), lats = pts.map((p) => p[1]);
    const mobile = window.innerWidth < 768;
    m.fitBounds(
      [[Math.min(...lons), Math.min(...lats)], [Math.max(...lons), Math.max(...lats)]],
      { padding: mobile ? { top: 70, left: 40, right: 40, bottom: Math.round(window.innerHeight * 0.5) } : 110, maxZoom: 20, duration: 700 },
    );
    // Animation: pulsierende Füllung und laufende Umrandung
    const dash = [[0, 2, 2], [0.5, 2, 1.5], [1, 2, 1], [1.5, 2, 0.5], [2, 2, 0], [0, 0.5, 2, 1.5], [0, 1, 2, 1], [0, 1.5, 2, 0.5]];
    let raf = 0, last = -1;
    const t0 = performance.now();
    const tick = (t: number) => {
      const s = (t - t0) / 1000;
      m.setPaintProperty("focus-fill", "fill-opacity", 0.2 + 0.3 * (0.5 + 0.5 * Math.sin(s * 4)));
      const step = Math.floor(s * 10) % dash.length;
      if (step !== last) {
        last = step;
        m.setPaintProperty("focus-line", "line-dasharray", dash[step]);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusKey, mapReady]);

  // Heatmap: im Schritt „Analyse“ für die fertige Mähfläche, davor für das Grundstück
  // Steigung erst ab dem Schritt „Analyse“ zeigen
  const heatmap: SlopeHeatmap | null = state.step >= STEP_SLOPE && state.slope?.forKey === slopeKey(state) ? state.slope.heatmap : null;
  // Im Schritt „Analyse“ die Steigung automatisch zeigen
  useEffect(() => {
    const m = map.current;
    // Mähflächen im Schritt „Analyse“ nur leicht füllen, damit die Heatmap lesbar bleibt
    if (m && mapReady) m.setPaintProperty("plan-fill", "fill-opacity", state.step === STEP_SLOPE ? 0.08 : 0.4);
    if (m && mapReady && state.step !== STEP_SLOPE) (m.getSource("spot") as GeoJSONSource).setData(EMPTY_FC);
    if (state.step === STEP_SLOPE) setShowSlope(true);
  }, [state.step, mapReady]);
  // 3D-Gelände nur im Schritt „Analyse“
  useEffect(() => {
    const m = map.current;
    if (m && mapReady && state.step !== STEP_SLOPE && view3d.on) {
      hideTerrain3D(m);
      setView3d({ on: false, busy: false, exag: 1 });
    }
  }, [state.step, mapReady, view3d.on]);
  const toggle3d = useCallback(async () => {
    const m = map.current;
    if (!m) return;
    if (view3d.on) {
      hideTerrain3D(m);
      setView3d({ on: false, busy: false, exag: 1 });
      return;
    }
    const pts = state.plan.zones.flatMap((z) => z.polygon[0]);
    if (!pts.length) return;
    const bbox: [number, number, number, number] = [Math.min(...pts.map((p) => p[0])), Math.min(...pts.map((p) => p[1])), Math.max(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[1]))];
    setView3d({ on: false, busy: true, exag: 1 });
    try {
      const r = await showTerrain3D(m, bbox, 1);
      setView3d({ on: true, busy: false, reliefM: r.reliefM, exag: 1 });
    } catch {
      setView3d({ on: false, busy: false, exag: 1, error: true });
    }
  }, [view3d.on, state.plan.zones]);
  const showSpot = useCallback((p: LonLat) => {
    const m = map.current;
    if (!m) return;
    (m.getSource("spot") as GeoJSONSource).setData({ type: "FeatureCollection", features: [{ type: "Feature", properties: {}, geometry: { type: "Point", coordinates: p } }] });
    m.flyTo({ center: p, zoom: 20, duration: 700 });
  }, []);
  // Steigungs-Heatmap als Bildquelle (im Browser gezeichnet, nichts wird gespeichert)
  useEffect(() => {
    const m = map.current;
    if (!m || !mapReady) return;
    if (m.getLayer("slope")) m.removeLayer("slope");
    if (m.getSource("slope")) m.removeSource("slope");
    if (!heatmap || !showSlope) return;
    const bytes = Uint8Array.from(atob(heatmap.classes), (ch) => ch.charCodeAt(0));
    const canvas = document.createElement("canvas");
    canvas.width = heatmap.w;
    canvas.height = heatmap.h;
    const ctx = canvas.getContext("2d")!;
    const img = ctx.createImageData(heatmap.w, heatmap.h);
    const rgb = SLOPE_CLASSES.map((c) => [1, 3, 5].map((i) => parseInt(c.color.slice(i, i + 2), 16)));
    bytes.forEach((v, i) => {
      if (v === 255) return;
      img.data.set([...rgb[v], 150], i * 4);
    });
    ctx.putImageData(img, 0, 0);
    m.addSource("slope", { type: "image", url: canvas.toDataURL(), coordinates: heatmap.corners as [[number, number], [number, number], [number, number], [number, number]] });
    m.addLayer({ id: "slope", type: "raster", source: "slope", paint: { "raster-resampling": "nearest", "raster-fade-duration": 0 } }, "parcels-fill");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [heatmap?.classes, showSlope, mapReady]);

  // Kartenbild für das PDF: auf die Mähflächen zoomen, Steigung ein- oder ausblenden, Bild aus dem Kartencanvas
  const showSlopeRef = useRef(showSlope);
  showSlopeRef.current = showSlope;
  const captureMap = useCallback(
    async (mode: "plan" | "slope"): Promise<string | null> => {
      const m = map.current;
      if (!m) return null;
      const pts = state.plan.zones.flatMap((z) => z.polygon[0]);
      if (!pts.length) return null;
      if (mode === "slope" && !showSlopeRef.current) {
        setShowSlope(true);
        await new Promise((r) => setTimeout(r, 300));
      }
      // für das PDF immer im Querformat aufnehmen, unabhängig vom aktuellen Layout
      const el = m.getContainer();
      const prevStyle = el.getAttribute("style");
      el.style.cssText += ";position:fixed;left:0;top:0;width:1200px;height:800px;z-index:-1;";
      m.resize();
      const lons = pts.map((p) => p[0]), lats = pts.map((p) => p[1]);
      m.fitBounds([[Math.min(...lons), Math.min(...lats)], [Math.max(...lons), Math.max(...lats)]], { padding: 40, maxZoom: 20, duration: 0 });
      const had = m.getLayer("slope") ? (m.getLayoutProperty("slope", "visibility") ?? "visible") : null;
      if (had) m.setLayoutProperty("slope", "visibility", mode === "slope" ? "visible" : "none");
      await new Promise<void>((resolve) => {
        const t = setTimeout(resolve, 5000);
        m.once("idle", () => {
          clearTimeout(t);
          resolve();
        });
        m.triggerRepaint();
      });
      let url: string | null = null;
      try {
        url = m.getCanvas().toDataURL("image/jpeg", 0.85);
      } catch {
        url = null;
      }
      if (had) m.setLayoutProperty("slope", "visibility", had as "visible" | "none");
      if (prevStyle == null) el.removeAttribute("style");
      else el.setAttribute("style", prevStyle);
      m.resize();
      return url;
    },
    [state.plan.zones],
  );

  const updatePlan = useCallback((fn: (p: GardenPlan) => GardenPlan) => update((s) => ({ ...s, plan: fn(s.plan) })), [update]);
  const editor = useDrawEditor({ map: map.current, mapReady, active: false, plan: state.plan, updatePlan });

  // ---- Malmodus ----
  /** Raster → Plan (Zonen und Nicht-mähen-Flächen) und Zustand */
  const applyGrid = useCallback(
    (g: PaintGrid, drawnOnCanvas = false) => {
      // „Nicht mähen“ gibt es nicht mehr: alles, was nicht grün ist, ist kein Mähbereich
      for (let i = 0; i < g.data.length; i++) if (g.data[i] === NO_MOW) g.data[i] = NONE;
      const rle = encodeRLE(g.data);
      // nur bei Pinselstrichen ist das Bild schon gezeichnet; sonst (Erkennung, Schieber) neu zeichnen
      if (drawnOnCanvas) paintEditorRef.current?.markEncoded(rle);
      const v = vectorize(g);
      update((s) => ({
        ...s,
        paint: { origin: g.origin, minX: g.minX, maxY: g.maxY, res: g.res, w: g.w, h: g.h, rle },
        plan: {
          ...s.plan,
          zones: v.zones.map((z, i) => ({ id: `paint-z${i}`, name: i === 0 ? "Hauptfläche" : `Zone ${i + 1}`, color: ZONE_COLORS[i % ZONE_COLORS.length], polygon: z.polygon })),
          obstacles: [],
        },
      }));
    },
    [update],
  );
  const paintEditor = usePaintEditor({ map: map.current, mapReady, active: state.step === STEP_AREAS, paint: state.paint, tool: paintTool, sizePx: paintSize, onStroke: (g: PaintGrid) => applyGrid(g, true) });
  const paintEditorRef = useRef(paintEditor);
  paintEditorRef.current = paintEditor;

  /** Empfindlichkeit der Rasenerkennung (0 = nur sattes Grün, 1 = auch blasses Gras) */
  const [sensitivity, setSensitivity] = useState(0.5);
  const [hasDetection, setHasDetection] = useState(false);
  /** Hindernisse der letzten Erkennung (Gebäude, Pools, Wege …), bleiben bei jeder Empfindlichkeit ausgespart */
  const detectedObstacles = useRef<{ kind?: string; polygon: GardenPlan["zones"][number]["polygon"] }[]>([]);
  /** Hindernisse, die nie gemäht werden; unsichere (Strauch, Beet) nur bei normaler oder geringer Empfindlichkeit */
  const hardObstacles = (sens: number) => detectedObstacles.current.filter((o) => sens < 0.7 || (o.kind !== "sonstiges" && o.kind !== "gemuesebeet")).map((o) => o.polygon);
  const paintBbox = useCallback((): [number, number, number, number] | null => {
    const s = stateRef.current;
    const parcels = s.plan.parcels.map((p) => p.polygon);
    if (parcels.length) return bboxOf(parcels, 0);
    if (s.address) {
      // selbst einzeichnen: Bereich von 160 × 160 m um den gewählten Punkt
      const pr = new LocalProjection(s.address.position);
      const [a, b] = pr.toLonLat([-80, -80]);
      const [c, d] = pr.toLonLat([80, 80]);
      return [a, b, c, d];
    }
    return null;
  }, []);
  const sensTimer = useRef<number | undefined>(undefined);
  const changeSensitivity = useCallback(
    (v: number) => {
      setSensitivity(v);
      window.clearTimeout(sensTimer.current);
      sensTimer.current = window.setTimeout(() => {
        const lawn = lawnPolygonsFor(v);
        const bbox = paintBbox();
        if (!lawn || !bbox) return;
        const g = createGrid(bbox, 8);
        fillPolygons(g, lawn, MOW);
        fillPolygons(g, hardObstacles(v), NONE);
        applyGrid(g);
      }, 120);
    },
    [applyGrid, paintBbox],
  );

  /** neues Malraster, auf Wunsch aus Luftbild/Höhenmodell vorgezeichnet */
  const initPaint = useCallback(
    async (suggest: boolean) => {
      const parcels = stateRef.current.plan.parcels.map((p) => p.polygon);
      const bbox = paintBbox();
      if (!bbox) return;
      const g = createGrid(bbox, 8);
      if (suggest && parcels.length) {
        setPaintBusy(true);
        try {
          const r = await apiFetch("/api/detect", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ parcels }) });
          if (!r.ok) throw new Error(String(r.status));
          const d = await r.json();
          const sg = d.suggestions as { type: string; kind?: string; polygon: GardenPlan["zones"][number]["polygon"] }[];
          detectedObstacles.current = sg.filter((x) => x.type === "obstacle");
          fillPolygons(g, lawnPolygonsFor(sensitivity) ?? sg.filter((x) => x.type === "zone").map((x) => x.polygon), MOW);
          fillPolygons(g, hardObstacles(sensitivity), NONE);
          setHasDetection(lawnPolygonsFor(sensitivity) != null);
          if (d.heatmap && d.heatmap.classes.length < 200_000)
            set((st) => ({ ...st, analysis: { forKey: analysisKey(st), suggestions: d.suggestions, terrain: d.terrain, detection: true, heatmap: d.heatmap } }));
        } catch {
          // ohne Erkennung: Grundstück grün vorbelegen
          fillPolygons(g, parcels, MOW);
        }
        setPaintBusy(false);
      }
      applyGrid(g);
    },
    [applyGrid, set, paintBbox, sensitivity],
  );
  // Beim ersten Öffnen automatisch vorzeichnen
  useEffect(() => {
    if (loaded && mapReady && state.step === STEP_AREAS && !state.paint && !paintBusy) void initPaint(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded, mapReady, state.step, state.paint]);
  // Malen: Handy-Panel einklappen, Karte auf das Grundstück
  useEffect(() => {
    // Handy: nur beim Malen das Panel einklappen, sonst offen
    setSheetOpen(state.step !== STEP_AREAS);
    if (state.step !== STEP_AREAS) return;
    const pts = state.plan.parcels.flatMap((p) => p.polygon[0]);
    if (pts.length && map.current) {
      const lons = pts.map((p) => p[0]), lats = pts.map((p) => p[1]);
      map.current.fitBounds([[Math.min(...lons), Math.min(...lats)], [Math.max(...lons), Math.max(...lats)]], { padding: window.innerWidth < 768 ? { top: 120, bottom: 120, left: 20, right: 20 } : 60, maxZoom: 20, duration: 600 });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.step, mapReady]);

  // Beim Zeichnen auf dem Handy die Karte freigeben; Esc bricht ab
  useEffect(() => {
    if (!editor.target) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && editor.cancelDrawing();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor.target]);

  // Nach dem Laden gespeicherten Ausschnitt wiederherstellen
  useEffect(() => {
    if (loaded && mapReady && state.address) map.current?.jumpTo({ center: state.address.position, zoom: 19 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded, mapReady]);

  const toggleParcelAt = useCallback(
    async (pos: LonLat) => {
      setParcelStatus("loading");
      try {
        const res = await apiFetch(`/api/parcels?lon=${pos[0]}&lat=${pos[1]}`);
        if (!res.ok) throw new Error(String(res.status));
        const json = await res.json();
        const hit = json.data[0];
        if (!hit) {
          setParcelStatus("none");
          return;
        }
        setParcelStatus("idle");
        // Auf das Grundstück zoomen, wenn es das erste ist (z. B. nach Adresssuche)
        if (stateRef.current.plan.parcels.length === 0) {
          const ring: LonLat[] = hit.polygon[0];
          const lons = ring.map((c) => c[0]);
          const lats = ring.map((c) => c[1]);
          map.current?.fitBounds(
            [
              [Math.min(...lons), Math.min(...lats)],
              [Math.max(...lons), Math.max(...lats)],
            ],
            { padding: 60, maxZoom: 19, duration: 800 },
          );
        }
        update((s) => {
          const exists = s.plan.parcels.some((p) => p.id === hit.id);
          const parcels = exists
            ? s.plan.parcels.filter((p) => p.id !== hit.id)
            : [...s.plan.parcels, { id: hit.id, label: `KG ${hit.kg}, Gst. ${hit.gnr}`, polygon: hit.polygon }];
          return { ...s, parcelsConfirmed: false, manualMode: false, plan: { ...s.plan, parcels } };
        });
      } catch {
        setParcelStatus("error");
      }
    },
    [update],
  );

  // Klick auf Karte im Schritt "Standort" wählt Grundstück an/ab
  useEffect(() => {
    const m = map.current;
    if (!m || !mapReady) return;
    const onClick = (e: maplibregl.MapMouseEvent) => {
      if (stateRef.current.step !== 0) return;
      if (m.getZoom() < 16) {
        m.easeTo({ center: e.lngLat, zoom: 18 });
        return;
      }
      void toggleParcelAt([e.lngLat.lng, e.lngLat.lat]);
    };
    m.on("click", onClick);
    return () => {
      m.off("click", onClick);
    };
  }, [mapReady, toggleParcelAt]);

  // Tastenkürzel Rückgängig/Wiederherstellen
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || (e.target as HTMLElement)?.tagName === "INPUT") return;
      if (e.key.toLowerCase() === "z" && !e.shiftKey) {
        e.preventDefault();
        undo();
      } else if (e.key.toLowerCase() === "y" || (e.key.toLowerCase() === "z" && e.shiftKey)) {
        e.preventDefault();
        redo();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [undo, redo]);

  const locate = () => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (p) => {
        const pos: LonLat = [p.coords.longitude, p.coords.latitude];
        map.current?.flyTo({ center: pos, zoom: 18 });
        update((s) => ({ ...s, address: { label: "Aktueller Standort", position: pos } }));
      },
      () => alertless("Standort konnte nicht bestimmt werden."),
      { enableHighAccuracy: true, timeout: 10_000 },
    );
  };
  const [toast, setToast] = useState<string | null>(null);
  function alertless(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(null), 4000);
  }

  const checking = false;
  /** Grundstück nicht im Kataster: ab dem aktuellen Kartenausschnitt selbst einzeichnen */
  const startManual = () => {
    const m = map.current;
    if (m && m.getZoom() < 16 && !stateRef.current.address) {
      alertless("Bitte zuerst die Adresse suchen oder zum Garten hineinzoomen.");
      return;
    }
    const c = m && m.getZoom() >= 16 ? m.getCenter() : null;
    const center: LonLat | null = c ? [c.lng, c.lat] : (stateRef.current.address?.position ?? null);
    if (!center) return;
    set((s) => ({
      ...s,
      manualMode: true,
      parcelsConfirmed: false,
      address: { label: s.address?.label ?? "Eigener Garten", position: center },
      paint: null,
      plan: { ...s.plan, parcels: [], zones: [], obstacles: [] },
      step: STEP_AREAS,
    }));
  };
  const manualRect = useMemo(() => {
    if (!state.address) return [];
    const pr = new LocalProjection(state.address.position);
    return [[[[-80, -80], [80, -80], [80, 80], [-80, 80], [-80, -80]].map((p) => pr.toLonLat(p as [number, number]))]];
  }, [state.address]);
  const [confirmReset, setConfirmReset] = useState(false);
  const productStage = state.step >= STEP_MANUFACTURER;
  const canNext =
    state.step === 0
      ? state.plan.parcels.length > 0
      : state.step === STEP_AREAS
        ? areas.netMowingM2 > 0
        : state.step === STEP_SLOPE
          ? true
          : state.step === STEP_MANUFACTURER
            ? true
            : state.step === STEP_RECOMMEND
              ? true
              : false;
  // Im Malmodus gibt es keine Prüf-Phase mehr: „Weiter“ und „Zurück“ wechseln direkt den Schritt
  const next = () => set((s) => ({ ...s, step: Math.min(s.step + 1, STEPS.length - 1) }));
  const back = () => set((s) => ({ ...s, step: Math.max(0, s.step - 1) }));

  return (
    <div className="relative flex h-dvh flex-col md:flex-row">
      {/* Karte: ab „Hersteller“ tritt sie in den Hintergrund (Handy: schmaler Streifen oben, Desktop: schmale Spalte) */}
      <div className={`relative ${productStage ? "max-md:h-[22dvh] max-md:flex-none md:w-[34%] md:flex-none" : "flex-1"}`}>
        {/* Wrapper nötig: maplibre-CSS setzt position:relative auf den Kartencontainer */}
        <div className="absolute inset-0">
          <div ref={mapEl} className="h-full w-full" aria-label="Karte" />
        </div>
        <div className={`absolute left-3 top-3 z-10 flex gap-2 ${productStage ? "hidden" : ""}`}>
          <div className="flex overflow-hidden rounded-xl bg-white shadow">
            {(["ortho", "street"] as const).map((b) => (
              <button key={b} onClick={() => setBase(b)} className={`px-3 py-2 text-sm font-medium ${base === b ? "bg-anthracite text-white" : ""}`}>
                {b === "ortho" ? "Luftbild" : "Karte"}
              </button>
            ))}
            {base === "ortho" && (
              <button
                onClick={() => setLabels((l) => !l)}
                aria-pressed={labels}
                title="Orte und Straßen einblenden"
                className={`border-l border-black/10 px-3 py-2 text-sm font-medium ${labels ? "bg-brand text-white" : ""}`}
              >
                Beschriftung
              </button>
            )}
          </div>
          <div className="flex overflow-hidden rounded-xl bg-white shadow">
            <button disabled={!canUndo} onClick={undo} title="Rückgängig (Strg+Z)" className="px-3 py-2 text-sm disabled:opacity-30">
              ↶
            </button>
            <button disabled={!canRedo} onClick={redo} title="Wiederherstellen (Strg+Y)" className="px-3 py-2 text-sm disabled:opacity-30">
              ↷
            </button>
          </div>
        </div>
        {state.step === STEP_AREAS && editor.target && (
          <div className="absolute inset-x-3 top-16 z-10 mx-auto max-w-md rounded-2xl bg-anthracite/90 p-3 text-sm text-white shadow-lg">
            <div className="flex items-center justify-between gap-2">
              <p className="font-semibold">{targetLabel(editor.target)} zeichnen</p>
              <button onClick={editor.cancelDrawing} className="rounded-lg bg-white/15 px-3 py-1 text-xs font-semibold">
                Abbrechen
              </button>
            </div>
            <p className="mt-1 text-xs text-white/85">{hint(editor.target, editor.shape)}</p>
          </div>
        )}
        {state.step === STEP_AREAS && (
          <div className="pointer-events-none absolute inset-x-2 bottom-24 z-10 flex justify-center md:bottom-10">
            <PaintToolbar
              tool={paintTool}
              setTool={setPaintTool}
              size={paintSize}
              setSize={setPaintSize}
              areaM2={areas.netMowingM2}
              onNext={next}
              sensitivity={sensitivity}
              onSensitivity={hasDetection ? changeSensitivity : undefined}
            />
          </div>
        )}
        <PointCloud
          map={map.current}
          active={(state.step === STEP_AREAS && paintBusy) || (state.step === STEP_SLOPE && slopeBusy)}
          polygons={
            state.step === STEP_SLOPE
              ? state.plan.zones.map((z) => z.polygon)
              : state.plan.parcels.length
                ? state.plan.parcels.map((p) => p.polygon)
                : manualRect
          }
        />
        {((state.step === STEP_AREAS && paintBusy) || (state.step === STEP_SLOPE && slopeBusy)) && (
          <div className="pointer-events-none absolute left-1/2 top-16 z-20 flex -translate-x-1/2 items-center gap-3 whitespace-nowrap rounded-2xl bg-white/95 px-5 py-3 text-sm font-semibold shadow-lg" role="status" aria-live="polite">
            <span className="inline-block h-5 w-5 animate-spin rounded-full border-[3px] border-lawn border-t-transparent" />
            {state.step === STEP_SLOPE ? "Gelände wird analysiert …" : "Grundstück wird analysiert …"}
          </div>
        )}
        {state.step === STEP_SLOPE && state.plan.zones.length > 0 && !slopeBusy && (
          <div className="absolute left-3 top-16 z-10 flex flex-col items-start gap-2">
            <button
              onClick={() => void toggle3d()}
              disabled={view3d.busy}
              aria-pressed={view3d.on}
              className="flex items-center gap-2 rounded-full bg-white px-4 py-2 text-sm font-semibold shadow-md disabled:opacity-70"
            >
              {view3d.busy ? <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-brand border-t-transparent" /> : <span aria-hidden>⛰</span>}
              {view3d.busy ? "3D-Gelände wird geladen …" : view3d.on ? "Zurück zur 2D-Karte" : "3D-Gelände anzeigen"}
            </button>
            {view3d.on && (
              <div className="rounded-2xl bg-white/95 px-3 py-2 text-xs shadow-md">
                <p>
                  Höhenunterschied im Garten: <strong>{(view3d.reliefM ?? 0).toLocaleString("de-AT", { maximumFractionDigits: 1 })} m</strong>
                </p>
                <label className="mt-1 flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={view3d.exag > 1}
                    onChange={(e) => {
                      const exag = e.target.checked ? 2 : 1;
                      if (map.current) setTerrainExaggeration(map.current, exag);
                      setView3d((v) => ({ ...v, exag }));
                    }}
                    className="accent-[var(--color-brand)]"
                  />
                  Relief 2-fach überhöht
                </label>
                <p className="mt-1 text-anthracite-light">Mit zwei Fingern bzw. rechter Maustaste drehen und neigen.</p>
              </div>
            )}
            {view3d.error && <p className="rounded-full bg-white px-3 py-1.5 text-xs shadow">Geländemodell gerade nicht erreichbar.</p>}
          </div>
        )}
        {parcelStatus === "loading" && <div className="absolute left-1/2 top-3 z-10 -translate-x-1/2 rounded-full bg-white px-4 py-2 text-sm shadow">Grundstück wird geladen …</div>}
        {toast && <div className="absolute left-1/2 top-14 z-10 -translate-x-1/2 rounded-full bg-anthracite px-4 py-2 text-sm text-white shadow">{toast}</div>}
      </div>

      {/* Panel: Desktop seitlich, mobil als Bottom Sheet */}
      <aside
        className={`z-20 flex min-h-0 flex-col bg-white md:shadow-xl ${
          productStage
            ? "max-md:-mt-4 max-md:flex-1 max-md:rounded-t-3xl md:flex-1"
            : `shadow-[0_-8px_30px_rgba(0,0,0,0.12)] max-md:absolute max-md:inset-x-0 max-md:bottom-0 max-md:rounded-t-3xl max-md:transition-[max-height] md:w-[400px] ${sheetOpen ? "max-md:max-h-[55dvh]" : "max-md:max-h-[92px]"}`
        }`}
      >
        {!productStage && <button className="mx-auto mt-2 h-1.5 w-12 shrink-0 rounded-full bg-black/20 md:hidden" aria-label="Bereich ein- oder ausklappen" onClick={() => setSheetOpen((o) => !o)} />}
        <div className={`flex items-center justify-between gap-3 px-5 pt-2 md:pt-4 ${productStage ? "mx-auto w-full max-w-3xl max-md:pt-4" : ""}`}>
          <Link href="/" className="hidden md:block" aria-label="Zur Startseite">
            <BrandLogo className="h-10 w-auto max-w-[160px] object-contain" />
          </Link>
          <p className="text-xs text-anthracite-light md:hidden">
            Schritt {state.step + 1} von {STEPS.length}: <strong className="text-anthracite">{STEPS[state.step]}</strong>
          </p>
          {confirmReset ? (
            <div className="flex shrink-0 items-center gap-1 text-xs md:text-sm" role="group" aria-label="Planung zurücksetzen?">
              <span className="max-sm:hidden">Alles löschen?</span>
              <button
                onClick={() => {
                  setConfirmReset(false);
                  reset();
                }}
                className="rounded-xl bg-accent px-3 py-1.5 font-bold text-white shadow-sm"
              >
                Ja, neu planen
              </button>
              <button onClick={() => setConfirmReset(false)} className="rounded-xl border border-black/15 px-3 py-1.5">
                Abbrechen
              </button>
            </div>
          ) : (
            <button
              onClick={() => setConfirmReset(true)}
              className="shrink-0 rounded-xl bg-accent px-3 py-1.5 text-xs font-bold text-white shadow-sm hover:brightness-110 md:text-sm"
            >
              ↺ Neu planen
            </button>
          )}
        </div>
        <nav aria-label="Fortschritt" className={`border-b border-black/5 px-5 pb-3 pt-2 ${productStage ? "mx-auto w-full max-w-3xl" : ""}`}>
          <ol className="flex gap-1">
            {STEPS.map((s, i) => (
              <li key={s} className="flex-1">
                <div className={`h-1.5 rounded-full ${i < state.step ? "bg-lawn" : i === state.step ? "bg-brand" : "bg-black/10"}`} />
                <span className={`mt-1 hidden text-[11px] md:block ${i === state.step ? "font-semibold" : "text-anthracite-light"}`}>{s}</span>
              </li>
            ))}
          </ol>
        </nav>

        <div className={`flex-1 overflow-y-auto px-5 py-4 ${productStage ? "md:px-10" : ""}`}>
          <div className={productStage ? "mx-auto max-w-3xl" : ""}>
          {state.step === 0 && (
            <div className="space-y-4">
              <h2 className="text-xl font-bold">Wo liegt Ihr Garten?</h2>
              <AddressSearch
                initial={state.address?.label}
                onSelect={(h) => {
                  update((s) => ({ ...s, address: { label: h.label, position: h.position } }));
                  map.current?.flyTo({ center: h.position, zoom: 18 });
                  // Grundstück an der Adresse nur vorschlagen, wenn noch keines gewählt ist
                  if (state.plan.parcels.length === 0) void toggleParcelAt(h.position);
                }}
              />
              <button onClick={locate} className="text-sm font-medium text-brand underline-offset-4 hover:underline">
                Meinen Standort verwenden
              </button>

              <div className="rounded-2xl bg-surface p-4 text-sm">
                <p className="font-semibold">Grundstück auswählen</p>
                <p className="mt-1 text-anthracite-light">Tippen Sie auf der Karte auf Ihr Grundstück. Weitere angrenzende Grundstücke können Sie dazu wählen, erneutes Antippen entfernt sie.</p>
                {state.plan.parcels.length > 0 && (
                  <ul className="mt-3 space-y-1">
                    {state.plan.parcels.map((p) => (
                      <li key={p.id} className="flex justify-between">
                        <span>{p.label}</span>
                      </li>
                    ))}
                    <li className="border-t border-black/10 pt-1 font-semibold">Fläche gesamt: ca. {m2(areas.parcelM2 ?? 0)}</li>
                  </ul>
                )}
                {parcelStatus === "none" && <p className="mt-2 text-brand">An dieser Stelle wurde kein Grundstück gefunden.</p>}
                {parcelStatus === "error" && <p className="mt-2 text-brand">Katasterdaten sind gerade nicht erreichbar. Sie können Ihren Garten trotzdem selbst einzeichnen.</p>}
                <p className="mt-3 text-xs text-anthracite-light">
                  Die Grenzen stammen aus der digitalen Katastralmappe und sind nur ungefähr. Sie können sie später korrigieren.
                </p>
              </div>

              <button onClick={startManual} className="text-sm text-anthracite-light underline underline-offset-4">
                Grundstück nicht dabei? Garten selbst einzeichnen
              </button>
            </div>
          )}

          {state.step === STEP_MANUFACTURER && (
            <div className="space-y-4">
              <h2 className="text-xl font-bold">Haben Sie bereits einen bevorzugten Hersteller?</h2>
              <p className="text-sm text-anthracite-light">Mehrfachauswahl möglich.</p>
              <button
                onClick={() => update((s) => ({ ...s, noPreference: !s.noPreference, manufacturers: [] }))}
                className={`w-full rounded-2xl border-2 p-4 text-left font-semibold ${state.noPreference ? "border-brand bg-brand/5" : "border-black/10"}`}
              >
                Keine Präferenz – besten Mähroboter finden
              </button>
              <div className="grid grid-cols-2 gap-3">
                {MANUFACTURERS.map((mf) => {
                  const on = state.manufacturers.includes(mf);
                  return (
                    <button
                      key={mf}
                      onClick={() =>
                        update((s) => ({
                          ...s,
                          noPreference: false,
                          manufacturers: on ? s.manufacturers.filter((x) => x !== mf) : [...s.manufacturers, mf],
                        }))
                      }
                      aria-pressed={on}
                      className={`flex h-24 flex-col items-center justify-center gap-2 rounded-2xl border-2 bg-white p-3 text-xs font-semibold ${on ? "border-brand bg-brand/5" : "border-black/10"}`}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={BRAND_LOGOS[mf]} alt="" className="h-8 max-w-[80%] object-contain" />
                      <span className={on ? "text-brand" : "text-anthracite-light"}>{mf}</span>
                    </button>
                  );
                })}
              </div>
              <div className="pt-2">
                <h3 className="font-semibold">Begrenzungskabel oder kabellos?</h3>
                <ul className="mt-2 space-y-1.5 text-sm text-anthracite-light">
                  <li>
                    <strong className="text-anthracite">Mit Kabel:</strong> Ein dünner Begrenzungsdraht wird bei der Installation am Rand der Mähfläche und um Beete knapp unter der Grasnarbe verlegt. Bewährt, unabhängig von Satellitenempfang und meist günstiger. Spätere Änderungen der Fläche bedeuten aber, das Kabel neu zu verlegen.
                  </li>
                  <li>
                    <strong className="text-anthracite">Kabellos:</strong> Die Modelle navigieren per Satellit (RTK) oder Kamera, es muss nichts verlegt werden. Die Mähfläche wird in der App festgelegt und lässt sich jederzeit ändern. Unter dichten Bäumen kann der Satellitenempfang eingeschränkt sein.
                  </li>
                </ul>
                <div className="mt-3 grid grid-cols-3 gap-2" role="radiogroup" aria-label="Begrenzungskabel">
                  {(
                    [
                      ["wire", "Mit Kabel"],
                      ["wireless", "Kabellos"],
                      ["any", "Egal"],
                    ] as const
                  ).map(([v, label]) => (
                    <button
                      key={v}
                      role="radio"
                      aria-checked={state.wirePreference === v}
                      onClick={() => update((s) => ({ ...s, wirePreference: v }))}
                      className={`rounded-2xl border-2 p-3 text-sm font-semibold ${state.wirePreference === v ? "border-brand bg-brand/5" : "border-black/10"}`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {checking && <AnalysisPanel state={state} update={update} set={set} onFocus={setFocusIds} />}

          {state.step === STEP_AREAS && <PaintPanel areas={areas} busy={paintBusy} hasPaint={Boolean(state.paint)} onSuggest={() => void initPaint(true)} onClear={() => void initPaint(false)} />}

          {state.step === STEP_SLOPE && <SlopePanel state={state} set={set} onShowSpot={showSpot} onBusy={setSlopeBusy} />}

          {state.step === STEP_RECOMMEND && <RecommendationPanel state={state} areas={areas} set={set} />}

          {state.step === STEP_RECOMMEND + 1 && <InquiryPanel state={state} areas={areas} captureMap={captureMap} />}
          </div>
        </div>

        <div className={`flex items-center gap-3 border-t border-black/5 px-5 py-3 ${productStage ? "mx-auto w-full max-w-3xl" : ""}`}>
          {state.step > 0 && (
            <button onClick={back} className="rounded-xl px-4 py-3 font-medium">
              Zurück
            </button>
          )}
          {state.step < STEPS.length - 1 && <button
            disabled={!canNext}
            onClick={next}
            className="ml-auto rounded-xl bg-brand px-6 py-3 font-bold text-white disabled:bg-black/15 disabled:text-black/40"
          >
            {checking ? "Weiter zum Anpassen" : "Weiter"}
          </button>}
        </div>
        <LegalLinks className={`px-5 pb-2 ${productStage ? "mx-auto w-full max-w-3xl" : ""} ${!productStage && !sheetOpen ? "max-md:hidden" : ""}`} />
      </aside>
    </div>
  );
}
