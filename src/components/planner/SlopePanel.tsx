"use client";
import { apiFetch } from "@/lib/local-api";
import { useCallback, useEffect, useState } from "react";
import type { LonLat } from "@/lib/geo/projection";
import { TerrainSummary } from "./AnalysisPanel";
import type { PlanState, SlopeAnalysis } from "./usePlanState";

const fmt0 = new Intl.NumberFormat("de-AT", { maximumFractionDigits: 0 });

/** Planstand, auf den sich die Steigungsanalyse bezieht */
export function slopeKey(s: PlanState): string {
  const z = s.plan.zones.map((x) => JSON.stringify(x.polygon)).join(";");
  const o = s.plan.obstacles.filter((x) => x.confirmed || x.source === "user" || x.source === "staff").map((x) => JSON.stringify(x.polygon)).join(";");
  let h = 0;
  const str = `${z}#${o}`;
  for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) | 0;
  return `${s.plan.zones.length}:${h}`;
}

type Props = {
  state: PlanState;
  set: (fn: (s: PlanState) => PlanState) => void;
  onShowSpot?: (p: LonLat) => void;
};

/** Schritt „Analyse“: Steigung der fertigen Mähfläche mit Heatmap und steilsten Stellen */
export default function SlopePanel({ state, set, onShowSpot }: Props) {
  const key = slopeKey(state);
  const a = state.slope?.forKey === key ? state.slope : null;
  const [status, setStatus] = useState<"idle" | "running" | "error">("idle");

  const run = useCallback(async () => {
    if (!state.plan.zones.length) return;
    setStatus("running");
    try {
      const obstacles = state.plan.obstacles.filter((x) => x.confirmed || x.source === "user" || x.source === "staff").map((o) => o.polygon);
      const r = await apiFetch("/api/slope", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ zones: state.plan.zones.map((z) => z.polygon), obstacles }) });
      if (!r.ok) throw new Error(String(r.status));
      const d = await r.json();
      const result: SlopeAnalysis = {
        forKey: key,
        terrain: { stats: d.stats, quality: d.quality, dataDate: d.dataDate, attribution: d.attribution, basis: "lawn" },
        edge: d.edge,
        steepSpots: d.steepSpots,
        heatmap: d.heatmap.classes.length < 200_000 ? d.heatmap : null,
      };
      set((s) => ({ ...s, slope: result }));
      setStatus("idle");
    } catch {
      setStatus("error");
    }
  }, [state.plan.zones, state.plan.obstacles, key, set]);

  useEffect(() => {
    if (!a && status !== "running") void run();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  if (!state.plan.zones.length) {
    return (
      <div className="space-y-3">
        <h2 className="text-xl font-bold">Geländeanalyse</h2>
        <p className="rounded-2xl bg-yellow-50 p-4 text-sm">Bitte zeichnen Sie zuerst im Schritt „Flächen“ eine Mähfläche ein.</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <h2 className="text-xl font-bold">Geländeanalyse Ihrer Mähfläche</h2>
      <p className="text-sm text-anthracite-light">
        Wir haben die Steigung Ihrer Mähfläche aus dem amtlichen Geländemodell (1-m-Raster) berechnet. Mit „Steigung anzeigen“ sehen Sie auf der Karte, wo es steil wird.
      </p>
      {status === "running" && <div className="animate-pulse rounded-2xl bg-surface p-4 text-sm">Steigung wird berechnet …</div>}
      {status === "error" && (
        <div className="rounded-2xl bg-surface p-4 text-sm">
          <p>Das Geländemodell ist gerade nicht erreichbar. Die Steigung wird bei der Beratung geprüft.</p>
          <button onClick={() => void run()} className="mt-2 underline">
            Erneut versuchen
          </button>
        </div>
      )}
      {a && status !== "running" && (
        <>
          <section className="rounded-2xl bg-surface p-4 text-sm">
            <h3 className="font-semibold">Steigung in der Mähfläche</h3>
            <TerrainSummary t={a.terrain} />
          </section>
          <section className="rounded-2xl bg-surface p-4 text-sm">
            <h3 className="font-semibold">Am Rand der Mähfläche</h3>
            <p className="mt-1 text-anthracite-light">
              {a.edge.sampleCount
                ? `Bis ${fmt0.format(a.edge.p95Percent)} %, an einzelnen Stellen bis ${fmt0.format(a.edge.maxPlausiblePercent)} %. Hersteller geben für den Rand meist eine geringere Steigung an als für die Fläche.`
                : "Für den Rand liegen keine ausreichenden Daten vor."}
            </p>
          </section>
          {a.steepSpots.length > 0 && (
            <section className="rounded-2xl bg-surface p-4 text-sm">
              <h3 className="font-semibold">Steilste Stellen</h3>
              <ul className="mt-2 space-y-1">
                {a.steepSpots.map((s, i) => (
                  <li key={i}>
                    <button onClick={() => onShowSpot?.(s.position)} className="flex w-full justify-between rounded-lg bg-white px-3 py-1.5 text-left hover:bg-accent/10">
                      <span>Stelle {i + 1}</span>
                      <span className="font-semibold">{fmt0.format(s.percent)} %</span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
          <p className="text-xs text-anthracite-light">Quelle: BEV – ALS Geländemodell 1 m (CC BY 4.0). Kleine Böschungen, Stufen und Mauern bildet das Modell nur ungefähr ab.</p>
        </>
      )}
    </div>
  );
}
