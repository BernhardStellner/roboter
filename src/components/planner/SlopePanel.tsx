"use client";
import { apiFetch } from "@/lib/local-api";
import { useCallback, useEffect, useState } from "react";
import type { LonLat } from "@/lib/geo/projection";
import { SLOPE_CLASSES } from "@/lib/terrain/slope";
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
  /** meldet, ob gerade gerechnet wird (für die Punktwolke auf der Karte) */
  onBusy?: (busy: boolean) => void;
};

/** Einfache Einstufung nach der Steigung, die 95 % der Mähfläche nicht überschreiten */
function verdict(p95: number): { title: string; text: string; color: string } {
  if (p95 < 15) return { title: "Eben bis leicht geneigt", text: "Für alle Mähroboter geeignet.", color: "#2e7d32" };
  if (p95 < 30) return { title: "Leicht hügelig", text: "Für die meisten Mähroboter geeignet.", color: "#7cb342" };
  if (p95 < 45) return { title: "Steil", text: "Nur geländegängige Modelle kommen in Frage.", color: "#fb8c00" };
  return { title: "Sehr steil", text: "Nur Allrad-Modelle, wir beraten Sie gerne.", color: "#e53935" };
}

/** Schritt „Analyse“: Steigung der fertigen Mähfläche mit Heatmap und steilsten Stellen */
export default function SlopePanel({ state, set, onShowSpot, onBusy }: Props) {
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
    onBusy?.(status === "running");
    return () => onBusy?.(false);
  }, [status, onBusy]);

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

  const v = a ? verdict(a.terrain.stats.p95Percent) : null;
  const shares = a?.terrain.stats.shareByClass ?? {};
  return (
    <div className="space-y-4">
      <h2 className="text-xl font-bold">Geländeanalyse</h2>
      {status === "running" && <div className="animate-pulse rounded-2xl bg-surface p-4 text-sm">Gelände wird analysiert …</div>}
      {status === "error" && (
        <div className="rounded-2xl bg-surface p-4 text-sm">
          <p>Das Geländemodell ist gerade nicht erreichbar. Die Steigung prüfen wir bei der Beratung.</p>
          <button onClick={() => void run()} className="mt-2 underline">
            Erneut versuchen
          </button>
        </div>
      )}
      {a && v && status !== "running" && (
        <>
          <section className="rounded-2xl border-2 p-4" style={{ borderColor: v.color }}>
            <p className="text-sm text-anthracite-light">Ihre Mähfläche ist</p>
            <p className="text-2xl font-bold" style={{ color: v.color }}>
              {v.title}
            </p>
            <p className="mt-1 text-sm">{v.text}</p>
            <p className="mt-3 text-sm">
              Steigung bis <strong>{fmt0.format(a.terrain.stats.p95Percent)} %</strong>
              {a.terrain.stats.maxPlausiblePercent > a.terrain.stats.p95Percent + 2 && <span className="text-anthracite-light"> (einzelne Stellen bis {fmt0.format(a.terrain.stats.maxPlausiblePercent)} %)</span>}
            </p>
          </section>
          <section className="text-sm">
            <p className="mb-2 font-semibold">Auf der Karte eingefärbt:</p>
            <ul className="space-y-1">
              {SLOPE_CLASSES.map((c) => (
                <li key={c.key} className="flex items-center gap-2">
                  <span className="inline-block h-3 w-3 rounded-sm" style={{ background: c.color }} />
                  <span className="flex-1">{c.label}</span>
                  <span className="text-anthracite-light">{fmt0.format((shares[c.key] ?? 0) * 100)} % der Fläche</span>
                </li>
              ))}
            </ul>
          </section>
          {a.steepSpots.length > 0 && (
            <button onClick={() => onShowSpot?.(a.steepSpots[0].position)} className="w-full rounded-xl border border-black/15 px-4 py-2.5 text-sm font-semibold">
              Steilste Stelle auf der Karte zeigen
            </button>
          )}
          <p className="text-xs text-anthracite-light">Quelle: BEV – Geländemodell 1 m (CC BY 4.0). Kleine Böschungen und Mauern sind nur ungefähr erfasst.</p>
        </>
      )}
    </div>
  );
}
