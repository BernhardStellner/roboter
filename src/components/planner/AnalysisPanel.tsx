"use client";
import { useCallback, useEffect, useState } from "react";
import { ZONE_COLORS } from "@/lib/geo/catalog";
import { bboxOf, buildSuggestions, type Suggestion } from "@/lib/geo/suggestions";
import { LocalProjection } from "@/lib/geo/projection";
import { SLOPE_CLASSES } from "@/lib/terrain/slope";
import type { GardenPlan } from "@/lib/geo/types";
import type { AnalysisState, PlanState, TerrainResult } from "./usePlanState";

const fmt0 = new Intl.NumberFormat("de-AT", { maximumFractionDigits: 0 });
const fmt1 = new Intl.NumberFormat("de-AT", { maximumFractionDigits: 1 });

export function analysisKey(s: PlanState): string {
  return s.plan.parcels.length ? s.plan.parcels.map((p) => p.id).sort().join("|") : `addr:${s.address?.position.join(",") ?? "-"}`;
}

/** Vorschlag in den Plan übernehmen */
export function applySuggestion(plan: GardenPlan, sg: Suggestion): GardenPlan {
  if (sg.type === "zone") {
    const n = plan.zones.length;
    return { ...plan, zones: [...plan.zones, { id: sg.id, name: n === 0 ? "Hauptfläche" : `Zone ${n + 1}`, color: ZONE_COLORS[n % ZONE_COLORS.length], polygon: sg.polygon }] };
  }
  return {
    ...plan,
    obstacles: [...plan.obstacles, { id: sg.id, kind: sg.kind ?? "sonstiges", label: sg.label, polygon: sg.polygon, source: "suggestion_cadastre", confirmed: true }],
  };
}

export interface SlopeHeatmap {
  w: number;
  h: number;
  corners: [number, number][];
  classes: string;
}

type Props = {
  state: PlanState;
  update: (fn: (s: PlanState) => PlanState) => void;
  set: (fn: (s: PlanState) => PlanState) => void;
};

type Group = { key: string; title: string; items: Suggestion[]; areaM2: number };

/** Gleichartige Hindernisse zusammenfassen (z. B. „12 Bäume“), Mähflächen einzeln */
function groupSuggestions(list: Suggestion[]): Group[] {
  const groups = new Map<string, Group>();
  for (const sg of list) {
    const key = sg.type === "zone" ? `zone:${sg.id}` : `obst:${sg.kind}:${sg.label.startsWith("Baum") ? "Baum" : sg.label}`;
    const g = groups.get(key) ?? { key, title: sg.label.startsWith("Baum") ? "Baum" : sg.label, items: [], areaM2: 0 };
    g.items.push(sg);
    g.areaM2 += sg.areaM2;
    groups.set(key, g);
  }
  return [...groups.values()];
}

const CONF: Record<string, { text: string; cls: string }> = {
  hoch: { text: "sicher", cls: "bg-lawn-light text-lawn" },
  mittel: { text: "Vorschlag", cls: "bg-yellow-100" },
  niedrig: { text: "unsicher", cls: "bg-orange-100" },
};

export default function AnalysisPanel({ state, update, set }: Props) {
  const [running, setRunning] = useState(false);
  const key = analysisKey(state);
  const a = state.analysis?.forKey === key ? state.analysis : null;

  /** Ersatzweg ohne Höhen-/Luftbildanalyse: nur Kataster und Gelände */
  const runFallback = useCallback(async (parcels: GardenPlan["parcels"][number]["polygon"][], bbox: [number, number, number, number]) => {
    const center: [number, number] = [(bbox[0] + bbox[2]) / 2, (bbox[1] + bbox[3]) / 2];
    const proj = new LocalProjection(center);
    const [hx, hy] = proj.toMetric([bbox[2], bbox[3]]);
    const radius = Math.min(160, Math.max(20, Math.ceil(Math.hypot(hx, hy))));
    const [lu, el] = await Promise.allSettled([
      parcels.length
        ? fetch(`/api/landuse?lon=${center[0]}&lat=${center[1]}&radius=${radius}`).then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
        : Promise.resolve({ data: [] }),
      fetch(`/api/elevation?minLon=${bbox[0]}&minLat=${bbox[1]}&maxLon=${bbox[2]}&maxLat=${bbox[3]}`).then((r) => (r.ok ? r.json() : Promise.reject(r.status))),
    ]);
    return {
      suggestions: lu.status === "fulfilled" ? buildSuggestions(parcels, lu.value.data) : [],
      terrain: el.status === "fulfilled" ? ({ stats: el.value.stats, quality: el.value.quality, dataDate: el.value.dataDate, attribution: el.value.attribution } as TerrainResult) : null,
      landUseError: lu.status === "rejected",
      terrainError: el.status === "rejected",
    };
  }, []);

  const run = useCallback(async () => {
    setRunning(true);
    const parcels = state.plan.parcels.map((p) => p.polygon);
    let bbox: [number, number, number, number] | null = null;
    if (parcels.length) bbox = bboxOf(parcels, 5);
    else if (state.address) {
      const pr = new LocalProjection(state.address.position);
      const [minLon, minLat] = pr.toLonLat([-40, -40]);
      const [maxLon, maxLat] = pr.toLonLat([40, 40]);
      bbox = [minLon, minLat, maxLon, maxLat];
    }
    if (!bbox) {
      setRunning(false);
      return;
    }
    let result: Omit<AnalysisState, "forKey"> | null = null;
    if (parcels.length) {
      try {
        const r = await fetch("/api/detect", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ parcels }) });
        if (r.ok) {
          const d = await r.json();
          // Große Heatmaps nicht im Browser-Speicher ablegen
          result = { suggestions: d.suggestions, terrain: { ...d.terrain }, detection: true, heatmap: d.heatmap.classes.length < 200_000 ? d.heatmap : null };
        }
      } catch {
        /* Ersatzweg */
      }
    }
    result ??= await runFallback(parcels, bbox);
    // Ohne Undo-Eintrag: das Analyseergebnis ist keine Benutzeränderung
    set((s) => ({ ...s, analysis: { forKey: key, ...result } }));
    setRunning(false);
  }, [state.plan.parcels, state.address, key, set, runFallback]);

  useEffect(() => {
    // Heatmap liegt nur im Speicher: nach dem Neuladen erneut analysieren, Entscheidungen bleiben erhalten
    if (!a && !running) void run();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const setStatus = (ids: string[], status: Suggestion["status"]) =>
    update((s) => {
      if (!s.analysis) return s;
      let plan = s.plan;
      const suggestions = s.analysis.suggestions.map((sg) => {
        if (!ids.includes(sg.id) || sg.status === status) return sg;
        if (status === "accepted" && !plan.zones.some((z) => z.id === sg.id) && !plan.obstacles.some((o) => o.id === sg.id)) plan = applySuggestion(plan, sg);
        if (status !== "accepted") plan = { ...plan, zones: plan.zones.filter((z) => z.id !== sg.id), obstacles: plan.obstacles.filter((o) => o.id !== sg.id) };
        return { ...sg, status };
      });
      return { ...s, plan, analysis: { ...s.analysis, suggestions } };
    });

  const open = a?.suggestions.filter((s) => s.status === "open") ?? [];
  const groups = groupSuggestions(a?.suggestions ?? []);

  return (
    <div className="space-y-4">
      <h2 className="text-xl font-bold">Automatische Analyse</h2>
      <p className="text-sm text-anthracite-light">
        Wir haben Luftbild, Höhenmodell und Kataster für Ihr Grundstück ausgewertet. Alles hier ist ein <strong>Vorschlag</strong>: Bitte prüfen Sie ihn am Luftbild, im nächsten Schritt können Sie alles anpassen.
      </p>

      {running && <div className="animate-pulse rounded-2xl bg-surface p-4 text-sm">Grundstück wird analysiert … (dauert einige Sekunden)</div>}

      {a && !running && (
        <>
          <section className="rounded-2xl bg-surface p-4 text-sm">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold">Erkannt</h3>
              {open.length > 1 && (
                <button onClick={() => setStatus(open.map((s) => s.id), "accepted")} className="rounded-lg bg-anthracite px-3 py-1.5 text-xs font-semibold text-white">
                  Alle übernehmen
                </button>
              )}
            </div>
            {a.landUseError && <p className="mt-2 text-brand">Daten sind gerade nicht erreichbar. Sie können Ihre Flächen im nächsten Schritt selbst einzeichnen.</p>}
            {!a.landUseError && a.suggestions.length === 0 && (
              <p className="mt-2 text-anthracite-light">Keine Vorschläge gefunden. Sie zeichnen Ihre Mähfläche im nächsten Schritt selbst ein.</p>
            )}
            <ul className="mt-3 space-y-2">
              {groups.map((g) => {
                const sg = g.items[0];
                const ids = g.items.map((x) => x.id);
                const openN = g.items.filter((x) => x.status === "open").length;
                const accN = g.items.filter((x) => x.status === "accepted").length;
                const status = openN ? "open" : accN ? "accepted" : "discarded";
                const conf = CONF[sg.confidence ?? "mittel"];
                return (
                  <li key={g.key} className={`rounded-xl border bg-white p-3 ${status === "discarded" ? "opacity-50" : ""} ${status === "accepted" ? "border-lawn" : "border-black/10"}`}>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-semibold">
                          {sg.type === "zone" ? "Mähfläche: " : g.items.length > 1 ? `${g.items.length} × ` : "Hindernis: "}
                          {sg.type === "zone" ? sg.label : g.title}
                        </p>
                        <p className="text-xs text-anthracite-light">
                          {g.title === "Baum" ? "" : `ca. ${fmt0.format(g.areaM2)} m² · `}
                          {sg.reason}
                        </p>
                      </div>
                      <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ${conf.cls}`}>{conf.text}</span>
                    </div>
                    <div className="mt-2 flex gap-2">
                      {status === "open" ? (
                        <>
                          <button onClick={() => setStatus(ids, "accepted")} className="rounded-lg bg-lawn px-3 py-1.5 text-xs font-semibold text-white">
                            Übernehmen
                          </button>
                          <button onClick={() => setStatus(ids, "discarded")} className="rounded-lg border border-black/15 px-3 py-1.5 text-xs font-semibold">
                            Verwerfen
                          </button>
                        </>
                      ) : (
                        <>
                          <span className="text-xs text-anthracite-light">{status === "accepted" ? "Übernommen – im nächsten Schritt bearbeitbar" : "Verworfen"}</span>
                          <button onClick={() => setStatus(ids, "open")} className="ml-auto text-xs underline">
                            Rückgängig
                          </button>
                        </>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>

          <section className="rounded-2xl bg-surface p-4 text-sm">
            <h3 className="font-semibold">Gelände</h3>
            {a.terrainError || !a.terrain ? (
              <p className="mt-2 text-anthracite-light">Das Geländemodell ist gerade nicht verfügbar. Die Steigung wird bei der Beratung geprüft.</p>
            ) : (
              <TerrainSummary t={a.terrain} />
            )}
          </section>

          <p className="text-xs text-anthracite-light">
            Quellen: Grundstücke und Gebäude BEV – Digitale Katastralmappe; Höhen BEV – ALS Gelände- und Oberflächenmodell 1 m; Luftbild basemap.at (alle CC BY 4.0). Daten und Luftbilder können veraltet sein.
          </p>
          <button onClick={() => void run()} className="text-sm text-anthracite-light underline underline-offset-4">
            Analyse neu starten
          </button>
        </>
      )}
    </div>
  );
}

function TerrainSummary({ t }: { t: TerrainResult }) {
  const s = t.stats;
  const qualityText = { hoch: "hoch", eingeschraenkt: "eingeschränkt", unzureichend: "nicht ausreichend" }[t.quality];
  return (
    <div className="mt-2 space-y-3">
      <dl className="grid grid-cols-3 gap-2 text-center">
        <div className="rounded-xl bg-white p-2">
          <dt className="text-[11px] text-anthracite-light">Durchschnitt</dt>
          <dd className="text-lg font-bold">{fmt1.format(s.meanPercent)} %</dd>
        </div>
        <div className="rounded-xl bg-white p-2">
          <dt className="text-[11px] text-anthracite-light">95 % der Fläche bis</dt>
          <dd className="text-lg font-bold">{fmt1.format(s.p95Percent)} %</dd>
        </div>
        <div className="rounded-xl bg-white p-2">
          <dt className="text-[11px] text-anthracite-light">Steilste Stellen</dt>
          <dd className="text-lg font-bold">{fmt1.format(s.maxPlausiblePercent)} %</dd>
        </div>
      </dl>
      <div>
        <div className="flex h-3 overflow-hidden rounded-full">
          {SLOPE_CLASSES.map((c) => (
            <div key={c.key} style={{ width: `${(s.shareByClass[c.key] ?? 0) * 100}%`, background: c.color }} title={`${c.label}: ${fmt0.format((s.shareByClass[c.key] ?? 0) * 100)} %`} />
          ))}
        </div>
        <ul className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-anthracite-light">
          {SLOPE_CLASSES.map((c) => (
            <li key={c.key} className="flex items-center gap-1">
              <span className="inline-block h-2 w-2 rounded-full" style={{ background: c.color }} />
              {c.label}: {fmt0.format((s.shareByClass[c.key] ?? 0) * 100)} %
            </li>
          ))}
        </ul>
      </div>
      <p className="text-xs text-anthracite-light">
        Höhe {fmt0.format(s.minElevation)}–{fmt0.format(s.maxElevation)} m · Datenqualität: {qualityText}
        {t.dataDate ? ` · Stand ${t.dataDate}` : ""}. {t.basis === "lawn" ? "Ausgewertet wurde die erkannte Rasenfläche." : "Ausgewertet wurde das Grundstück."}
      </p>
    </div>
  );
}
