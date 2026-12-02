"use client";
import { useCallback, useEffect, useState } from "react";
import { ZONE_COLORS } from "@/lib/geo/catalog";
import { bboxOf, buildSuggestions, type Suggestion } from "@/lib/geo/suggestions";
import { LocalProjection } from "@/lib/geo/projection";
import { SLOPE_CLASSES } from "@/lib/terrain/slope";
import type { GardenPlan } from "@/lib/geo/types";
import type { PlanState, TerrainResult } from "./usePlanState";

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

type Props = {
  state: PlanState;
  update: (fn: (s: PlanState) => PlanState) => void;
  set: (fn: (s: PlanState) => PlanState) => void;
};

export default function AnalysisPanel({ state, update, set }: Props) {
  const [running, setRunning] = useState(false);
  const key = analysisKey(state);
  const a = state.analysis?.forKey === key ? state.analysis : null;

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
    const suggestions = lu.status === "fulfilled" ? buildSuggestions(parcels, lu.value.data) : [];
    const terrain: TerrainResult | null =
      el.status === "fulfilled" ? { stats: el.value.stats, quality: el.value.quality, dataDate: el.value.dataDate, attribution: el.value.attribution } : null;
    // Ohne Undo-Eintrag: das Analyseergebnis ist keine Benutzeränderung
    set((s) => ({
      ...s,
      analysis: { forKey: key, suggestions, terrain, landUseError: lu.status === "rejected", terrainError: el.status === "rejected" },
    }));
    setRunning(false);
  }, [state.plan.parcels, state.address, key, set]);

  useEffect(() => {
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
        return { ...sg, status };
      });
      return { ...s, plan, analysis: { ...s.analysis, suggestions } };
    });

  const open = a?.suggestions.filter((s) => s.status === "open") ?? [];

  return (
    <div className="space-y-4">
      <h2 className="text-xl font-bold">Automatische Analyse</h2>
      <p className="text-sm text-anthracite-light">
        Wir haben Ihr Grundstück mit den Daten des Katasters und dem Geländemodell abgeglichen. Alles hier ist ein <strong>Vorschlag</strong>: Bitte prüfen Sie ihn am Luftbild, im nächsten Schritt können Sie alles anpassen.
      </p>

      {running && <div className="animate-pulse rounded-2xl bg-surface p-4 text-sm">Grundstück wird analysiert …</div>}

      {a && !running && (
        <>
          <section className="rounded-2xl bg-surface p-4 text-sm">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold">Erkannte Flächen</h3>
              {open.length > 1 && (
                <button onClick={() => setStatus(open.map((s) => s.id), "accepted")} className="rounded-lg bg-anthracite px-3 py-1.5 text-xs font-semibold text-white">
                  Alle übernehmen
                </button>
              )}
            </div>
            {a.landUseError && <p className="mt-2 text-brand">Katasterdaten sind gerade nicht erreichbar. Sie können Ihre Flächen im nächsten Schritt selbst einzeichnen.</p>}
            {!a.landUseError && a.suggestions.length === 0 && (
              <p className="mt-2 text-anthracite-light">Keine Vorschläge gefunden. Sie zeichnen Ihre Mähfläche im nächsten Schritt selbst ein.</p>
            )}
            <ul className="mt-3 space-y-2">
              {a.suggestions.map((sg) => (
                <li key={sg.id} className={`rounded-xl border bg-white p-3 ${sg.status === "discarded" ? "opacity-50" : ""} ${sg.status === "accepted" ? "border-lawn" : "border-black/10"}`}>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold">
                        {sg.type === "zone" ? "Mähfläche: " : "Hindernis: "}
                        {sg.label}
                      </p>
                      <p className="text-xs text-anthracite-light">
                        ca. {fmt0.format(sg.areaM2)} m² · {sg.reason}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-full bg-yellow-100 px-2 py-0.5 text-[11px] font-medium">Vorschlag</span>
                  </div>
                  <div className="mt-2 flex gap-2">
                    {sg.status === "open" ? (
                      <>
                        <button onClick={() => setStatus([sg.id], "accepted")} className="rounded-lg bg-lawn px-3 py-1.5 text-xs font-semibold text-white">
                          Übernehmen
                        </button>
                        <button onClick={() => setStatus([sg.id], "discarded")} className="rounded-lg border border-black/15 px-3 py-1.5 text-xs font-semibold">
                          Verwerfen
                        </button>
                      </>
                    ) : (
                      <span className="text-xs text-anthracite-light">{sg.status === "accepted" ? "Übernommen – im nächsten Schritt bearbeitbar" : "Verworfen"}</span>
                    )}
                  </div>
                </li>
              ))}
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
            Quellen: Nutzungsflächen und Grundstücke BEV – Digitale Katastralmappe (CC BY 4.0); Gelände BEV – ALS DTM 1 m (CC BY 4.0). Katasterdaten und Luftbilder können veraltet sein.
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
        {t.dataDate ? ` · Stand ${t.dataDate}` : ""}. Ausgewertet wurde der Grundstücksausschnitt; die Auswertung je Mähzone folgt bei der Empfehlung.
      </p>
    </div>
  );
}
