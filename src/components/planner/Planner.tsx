"use client";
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
import AreasPanel, { hint, targetLabel } from "./AreasPanel";
import { useDrawEditor } from "./useDrawEditor";
import { MANUFACTURERS, usePlanState, type PlanState } from "./usePlanState";

const STEPS = ["Standort", "Hersteller", "Analyse", "Flächen", "Empfehlung", "Anfrage"];
const STEP_AREAS = 3;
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
    const a = state.analysis && state.analysis.forKey === analysisKey(state) && state.step === 2 ? state.analysis : null;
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
    for (const id of ["parcels-fill", "parcels-line"]) m.setLayoutProperty(id, "visibility", editing ? "none" : "visible");
  }, [state, mapReady]);

  const heatmap: SlopeHeatmap | null = state.analysis?.forKey === analysisKey(state) ? (state.analysis.heatmap ?? null) : null;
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

  const updatePlan = useCallback((fn: (p: GardenPlan) => GardenPlan) => update((s) => ({ ...s, plan: fn(s.plan) })), [update]);
  const editor = useDrawEditor({ map: map.current, mapReady, active: state.step === STEP_AREAS, plan: state.plan, updatePlan });

  // Beim Zeichnen auf dem Handy die Karte freigeben; Esc bricht ab
  useEffect(() => {
    if (window.innerWidth < 768) setSheetOpen(!editor.target);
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
        const res = await fetch(`/api/parcels?lon=${pos[0]}&lat=${pos[1]}`);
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
          return { ...s, parcelsConfirmed: false, plan: { ...s.plan, parcels } };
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
      if (stateRef.current.step !== 0 || stateRef.current.manualMode) return;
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

  const canNext =
    state.step === 0
      ? state.parcelsConfirmed || state.manualMode
      : state.step === 1
        ? state.noPreference || state.manufacturers.length > 0
        : state.step === 2
          ? true
          : state.step === STEP_AREAS
            ? areas.netMowingM2 > 0 && !editor.target
            : false;

  return (
    <div className="relative flex h-dvh flex-col md:flex-row">
      {/* Karte */}
      <div className="relative flex-1">
        {/* Wrapper nötig: maplibre-CSS setzt position:relative auf den Kartencontainer */}
        <div className="absolute inset-0">
          <div ref={mapEl} className="h-full w-full" aria-label="Karte" />
        </div>
        <div className="absolute left-3 top-3 z-10 flex gap-2">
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
        {heatmap && (
          <div className="absolute bottom-10 left-3 z-10 rounded-xl bg-white p-2 text-xs shadow">
            <label className="flex items-center gap-2 font-medium">
              <input type="checkbox" checked={showSlope} onChange={(e) => setShowSlope(e.target.checked)} className="accent-brand" />
              Steigung anzeigen
            </label>
            {showSlope && (
              <ul className="mt-1 space-y-0.5">
                {SLOPE_CLASSES.map((c) => (
                  <li key={c.key} className="flex items-center gap-1.5">
                    <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: c.color }} />
                    {c.label}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
        {parcelStatus === "loading" && <div className="absolute left-1/2 top-3 z-10 -translate-x-1/2 rounded-full bg-white px-4 py-2 text-sm shadow">Grundstück wird geladen …</div>}
        {toast && <div className="absolute left-1/2 top-14 z-10 -translate-x-1/2 rounded-full bg-anthracite px-4 py-2 text-sm text-white shadow">{toast}</div>}
      </div>

      {/* Panel: Desktop seitlich, mobil als Bottom Sheet */}
      <aside
        className={`z-20 flex flex-col bg-white shadow-[0_-8px_30px_rgba(0,0,0,0.12)] max-md:absolute max-md:inset-x-0 max-md:bottom-0 max-md:rounded-t-3xl max-md:transition-[max-height] md:w-[400px] md:shadow-xl ${
          sheetOpen ? "max-md:max-h-[70dvh]" : "max-md:max-h-[88px]"
        }`}
      >
        <button className="mx-auto mt-2 h-1.5 w-12 rounded-full bg-black/20 md:hidden" aria-label="Bereich ein- oder ausklappen" onClick={() => setSheetOpen((o) => !o)} />
        <Link href="/" className="hidden px-5 pt-4 md:block" aria-label="Zur Startseite">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/logo" alt="ROTH powered by LET'S DOIT" className="h-10 w-auto" />
        </Link>
        <nav aria-label="Fortschritt" className="border-b border-black/5 px-5 pb-3 pt-3">
          <ol className="flex gap-1">
            {STEPS.map((s, i) => (
              <li key={s} className="flex-1">
                <div className={`h-1.5 rounded-full ${i < state.step ? "bg-lawn" : i === state.step ? "bg-brand" : "bg-black/10"}`} />
                <span className={`mt-1 hidden text-[11px] md:block ${i === state.step ? "font-semibold" : "text-anthracite-light"}`}>{s}</span>
              </li>
            ))}
          </ol>
          <p className="mt-1 text-xs text-anthracite-light md:hidden">
            Schritt {state.step + 1} von {STEPS.length}: {STEPS[state.step]}
          </p>
        </nav>

        <div className="flex-1 overflow-y-auto px-5 py-4">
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

              {state.plan.parcels.length > 0 && (
                <label className="flex items-start gap-3 rounded-2xl border border-black/10 p-4 text-sm">
                  <input
                    type="checkbox"
                    className="mt-0.5 h-5 w-5 accent-brand"
                    checked={state.parcelsConfirmed}
                    onChange={(e) => update((s) => ({ ...s, parcelsConfirmed: e.target.checked, manualMode: false }))}
                  />
                  Ja, das ist mein Grundstück.
                </label>
              )}
              <button
                onClick={() => update((s) => ({ ...s, manualMode: !s.manualMode, parcelsConfirmed: false }))}
                className="text-sm text-anthracite-light underline underline-offset-4"
              >
                {state.manualMode ? "Doch Grundstück aus dem Kataster wählen" : "Grundstück nicht dabei? Garten selbst einzeichnen"}
              </button>
            </div>
          )}

          {state.step === 1 && (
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
                      className={`rounded-2xl border-2 p-4 font-semibold ${on ? "border-brand bg-brand/5" : "border-black/10"}`}
                    >
                      {mf}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {state.step === 2 && <AnalysisPanel state={state} update={update} set={set} />}

          {state.step === STEP_AREAS && <AreasPanel plan={state.plan} areas={areas} updatePlan={updatePlan} editor={editor} />}

          {state.step > STEP_AREAS && (
            <div className="space-y-3">
              <h2 className="text-xl font-bold">{STEPS[state.step]}</h2>
              <p className="rounded-2xl bg-yellow-50 p-4 text-sm">
                Dieser Schritt wird in der nächsten Ausbaustufe umgesetzt (siehe ROADMAP.md). Ihre bisherige Planung bleibt in diesem Browser gespeichert.
              </p>
            </div>
          )}
        </div>

        <div className="flex items-center gap-3 border-t border-black/5 px-5 py-3">
          {state.step > 0 && (
            <button onClick={() => set((s) => ({ ...s, step: s.step - 1 }))} className="rounded-xl px-4 py-3 font-medium">
              Zurück
            </button>
          )}
          <button
            disabled={!canNext}
            onClick={() => set((s) => ({ ...s, step: Math.min(s.step + 1, STEPS.length - 1) }))}
            className="ml-auto rounded-xl bg-brand px-6 py-3 font-bold text-white disabled:bg-black/15 disabled:text-black/40"
          >
            Weiter
          </button>
        </div>
        <button onClick={reset} className="pb-3 text-xs text-anthracite-light underline">
          Planung zurücksetzen
        </button>
      </aside>
    </div>
  );
}
