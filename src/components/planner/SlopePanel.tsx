"use client";
import { apiFetch } from "@/lib/local-api";
import { useCallback, useEffect, useState } from "react";
import type { LonLat } from "@/lib/geo/projection";
import { SLOPE_CLASSES } from "@/lib/terrain/slope";
import type { PlanState, SlopeAnalysis, SlopeLevel } from "./usePlanState";
import { SLOPE_LEVELS, slopeKey } from "./slope-level";

export { effectiveSlope, SLOPE_LEVELS, slopeKey } from "./slope-level";

const fmt0 = new Intl.NumberFormat("de-AT", { maximumFractionDigits: 0 });

type Props = {
  state: PlanState;
  set: (fn: (s: PlanState) => PlanState) => void;
  onShowSpot?: (p: LonLat) => void;
  /** meldet, ob gerade gerechnet wird (für die Punktwolke auf der Karte) */
  onBusy?: (busy: boolean) => void;
};

function verdictLevel(p95: number): SlopeLevel {
  return p95 < 15 ? "flat" : p95 < 30 ? "hilly" : p95 < 45 ? "steep" : "verysteep";
}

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

  const o = state.slopeOverride?.forKey === key ? SLOPE_LEVELS.find((l) => l.level === state.slopeOverride!.level) ?? null : null;
  const detectedLevel = a ? verdictLevel(a.terrain.stats.p95Percent) : null;
  const v = o ? verdict(o.percent) : a ? verdict(a.terrain.stats.p95Percent) : null;
  const choose = (level: SlopeLevel | null) => set((s) => ({ ...s, slopeOverride: level && level !== detectedLevel ? { forKey: key, level } : null }));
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
            {o ? (
              <p className="mt-3 text-sm">
                <strong>Von Ihnen angepasst.</strong> <span className="text-anthracite-light">Erkannt wurde: Steigung bis {fmt0.format(a.terrain.stats.p95Percent)} %.</span>
              </p>
            ) : (
              <p className="mt-3 text-sm">
                Steigung bis <strong>{fmt0.format(a.terrain.stats.p95Percent)} %</strong>
                {a.terrain.stats.maxPlausiblePercent > a.terrain.stats.p95Percent + 2 && <span className="text-anthracite-light"> (einzelne Stellen bis {fmt0.format(a.terrain.stats.maxPlausiblePercent)} %)</span>}
              </p>
            )}
          </section>
          <section className="rounded-2xl bg-surface p-4 text-sm">
            <p className="font-semibold">Stimmt das? Sie kennen Ihren Garten am besten.</p>
            <p className="mb-3 text-anthracite-light">Wählen Sie, wie Sie Ihre Mähfläche einschätzen. Die Empfehlung richtet sich dann danach.</p>
            <div role="radiogroup" aria-label="Einschätzung der Steigung" className="grid grid-cols-2 gap-2">
              {SLOPE_LEVELS.map((l) => {
                const on = (o?.level ?? detectedLevel) === l.level;
                return (
                  <button
                    key={l.level}
                    role="radio"
                    aria-checked={on}
                    onClick={() => choose(l.level)}
                    className={`rounded-xl border-2 px-3 py-2 text-left ${on ? "border-brand bg-white" : "border-transparent bg-white/60"}`}
                  >
                    <span className="block font-semibold">{l.title}</span>
                    <span className="block text-xs text-anthracite-light">{l.level === detectedLevel ? "so erkannt" : l.hint}</span>
                  </button>
                );
              })}
            </div>
            {o && (
              <button onClick={() => choose(null)} className="mt-2 text-xs underline">
                Erkannte Steigung verwenden
              </button>
            )}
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
          <section className="rounded-2xl bg-surface p-4 text-sm">
            <p className="font-semibold">Mobilnetz am Grundstück</p>
            <p className="mt-1 text-anthracite-light">
              Kabellose Mähroboter (Satellit/RTK) und die App-Steuerung brauchen meist Mobilnetz. Die Abdeckung können Sie auf den Karten der Netzbetreiber prüfen:
            </p>
            <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
              <a className="underline" href="https://www.a1.net/hilfe-support/netzabdeckung/" target="_blank" rel="noopener noreferrer">A1</a>
              <a className="underline" href="https://www.magenta.at/netz/" target="_blank" rel="noopener noreferrer">Magenta</a>
              <a className="underline" href="https://www.drei.at/de/info/netzabdeckung/" target="_blank" rel="noopener noreferrer">Drei</a>
              <a className="underline" href="https://www.breitbandatlas.gv.at/" target="_blank" rel="noopener noreferrer">Breitbandatlas</a>
            </p>
          </section>
          <p className="text-xs text-anthracite-light">Quelle: BEV – Geländemodell 1 m (CC BY 4.0). Kleine Böschungen und Mauern sind nur ungefähr erfasst.</p>
        </>
      )}
    </div>
  );
}
