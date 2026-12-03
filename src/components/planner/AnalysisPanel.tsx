"use client";
import { apiFetch } from "@/lib/local-api";
import { useCallback, useEffect, useMemo, useState } from "react";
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
  /** hebt die gerade geprüften Vorschläge auf der Karte hervor */
  onFocus?: (ids: string[]) => void;
};

type Group = { key: string; title: string; items: Suggestion[]; areaM2: number };

const KIND_ORDER = ["haus", "garage", "gartenhaus", "pool", "teich", "terrasse", "nicht_maehen", "hecke", "gemuesebeet", "blumenbeet", "sonstiges", "baum"];

/**
 * Prüfschritte: jede Mähfläche und jedes Hindernis einzeln, nur Bäume gesammelt (sonst zu viele Schritte).
 * Reihenfolge: Mähflächen, Gebäude, Wasser, befestigte Flächen, Hecken, Beete, Sonstiges, Bäume.
 */
function reviewSteps(list: Suggestion[]): Group[] {
  const steps: Group[] = [];
  const trees: Suggestion[] = [];
  for (const sg of list) {
    if (sg.type === "obstacle" && sg.kind === "baum") trees.push(sg);
    else steps.push({ key: sg.id, title: sg.label, items: [sg], areaM2: sg.areaM2 });
  }
  const rank = (g: Group) => (g.items[0].type === "zone" ? -1 : KIND_ORDER.indexOf(g.items[0].kind ?? "sonstiges"));
  steps.sort((a, b) => rank(a) - rank(b) || b.areaM2 - a.areaM2);
  if (trees.length) steps.push({ key: "baeume", title: trees.length > 1 ? `${trees.length} Bäume` : "Baum", items: trees, areaM2: trees.reduce((s, t) => s + t.areaM2, 0) });
  return steps;
}

function stepStatus(g: Group): Suggestion["status"] {
  if (g.items.some((x) => x.status === "open")) return "open";
  return g.items.some((x) => x.status === "accepted") ? "accepted" : "discarded";
}

const QUESTION: Record<string, string> = {
  zone: "Ist das Ihre Rasenfläche, die gemäht werden soll?",
  haus: "Ist hier ein Gebäude?",
  gartenhaus: "Steht hier eine Hütte, Garage oder Überdachung?",
  pool: "Ist hier ein Pool oder Teich?",
  nicht_maehen: "Ist das eine Einfahrt, ein Weg oder eine Terrasse?",
  hecke: "Ist hier eine Hecke?",
  gemuesebeet: "Ist hier ein Beet oder offener Boden?",
  sonstiges: "Ist hier ein Strauch oder Beet, um das herum gemäht wird?",
  baum: "Stehen hier Bäume? Markiert ist nur der Stamm – unter der Krone kann gemäht werden.",
};

const CONF: Record<string, { text: string; cls: string }> = {
  hoch: { text: "sicher", cls: "bg-lawn-light text-lawn" },
  mittel: { text: "Vorschlag", cls: "bg-yellow-100" },
  niedrig: { text: "unsicher", cls: "bg-orange-100" },
};

export default function AnalysisPanel({ state, update, set, onFocus }: Props) {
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
        ? apiFetch(`/api/landuse?lon=${center[0]}&lat=${center[1]}&radius=${radius}`).then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
        : Promise.resolve({ data: [] }),
      apiFetch(`/api/elevation?minLon=${bbox[0]}&minLat=${bbox[1]}&maxLon=${bbox[2]}&maxLat=${bbox[3]}`).then((r) => (r.ok ? r.json() : Promise.reject(r.status))),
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
        const r = await apiFetch("/api/detect", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ parcels }) });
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

  const steps = useMemo(() => reviewSteps(a?.suggestions ?? []), [a?.suggestions]);
  /** gewählter Prüfschritt; null = automatisch der erste offene */
  const [cursor, setCursor] = useState<string | null>(null);
  let curIdx = cursor ? steps.findIndex((g) => g.key === cursor) : -1;
  if (curIdx < 0) curIdx = steps.findIndex((g) => stepStatus(g) === "open");
  const current = curIdx >= 0 ? steps[curIdx] : null;
  const openCount = steps.filter((g) => stepStatus(g) === "open").length;
  const accepted = steps.filter((g) => stepStatus(g) === "accepted").length;
  const focusKey = !running && current ? current.items.map((x) => x.id).join("|") : "";
  useEffect(() => {
    onFocus?.(focusKey ? focusKey.split("|") : []);
  }, [focusKey, onFocus]);
  useEffect(() => () => onFocus?.([]), [onFocus]);

  const decide = (g: Group, status: Suggestion["status"]) => {
    setStatus(g.items.map((x) => x.id), status);
    // weiter zum nächsten offenen Schritt nach diesem
    const next = steps.findIndex((h, i) => i > steps.indexOf(g) && stepStatus(h) === "open");
    setCursor(next >= 0 ? steps[next].key : null);
  };

  return (
    <div className="space-y-4">
      <h2 className="text-xl font-bold">Erkannte Flächen prüfen</h2>
      <p className="text-sm text-anthracite-light">
        Wir haben Luftbild, Höhenmodell und Kataster für Ihr Grundstück ausgewertet. Bitte gehen Sie die erkannten Flächen <strong>nacheinander</strong> durch: Die jeweilige Fläche blinkt orange auf der Karte, Sie bestätigen oder verwerfen sie. Im nächsten Schritt können Sie alles anpassen.
      </p>

      {running && <div className="animate-pulse rounded-2xl bg-surface p-4 text-sm">Grundstück wird analysiert … (dauert einige Sekunden)</div>}

      {a && !running && (
        <>
          <section className="rounded-2xl bg-surface p-4 text-sm">
            {a.landUseError && <p className="text-brand">Daten sind gerade nicht erreichbar. Sie können Ihre Flächen im nächsten Schritt selbst einzeichnen.</p>}
            {!a.landUseError && steps.length === 0 && (
              <p className="text-anthracite-light">Keine Vorschläge gefunden. Sie zeichnen Ihre Mähfläche im nächsten Schritt selbst ein.</p>
            )}
            {current && (
              <div className="rounded-xl border-2 border-accent bg-white p-3" aria-live="polite">
                <div className="flex items-center justify-between text-xs text-anthracite-light">
                  <span>
                    Prüfung {curIdx + 1} von {steps.length}
                  </span>
                  <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${CONF[current.items[0].confidence ?? "mittel"].cls}`}>{CONF[current.items[0].confidence ?? "mittel"].text}</span>
                </div>
                <div className="mt-2 flex h-1.5 gap-0.5">
                  {steps.map((g, i) => {
                    const st = stepStatus(g);
                    return <div key={g.key} className={`flex-1 rounded-full ${i === curIdx ? "bg-accent" : st === "accepted" ? "bg-lawn" : st === "discarded" ? "bg-black/30" : "bg-black/10"}`} />;
                  })}
                </div>
                <p className="mt-3 font-semibold">{QUESTION[current.items[0].type === "zone" ? "zone" : (current.items[0].kind ?? "sonstiges")] ?? "Stimmt dieser Vorschlag?"}</p>
                <p className="mt-1 text-xs text-anthracite-light">
                  <span className="font-medium text-anthracite">{current.title}</span>
                  {current.key === "baeume" ? "" : ` · ca. ${fmt0.format(current.areaM2)} m²`} · {current.items[0].reason}
                </p>
                <p className="mt-1 text-[11px] text-anthracite-light">Auf der Karte orange umrandet.</p>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <button onClick={() => decide(current, "accepted")} className="rounded-lg bg-lawn px-3 py-2.5 text-sm font-semibold text-white">
                    ✓ Ja, stimmt
                  </button>
                  <button onClick={() => decide(current, "discarded")} className="rounded-lg border border-black/15 px-3 py-2.5 text-sm font-semibold">
                    ✗ Nein
                  </button>
                </div>
                <div className="mt-2 flex justify-between text-xs">
                  <button disabled={curIdx === 0} onClick={() => setCursor(steps[curIdx - 1].key)} className="underline disabled:opacity-30">
                    ← Zurück
                  </button>
                  {openCount > 1 && (
                    <button onClick={() => { setStatus(steps.flatMap((g) => g.items.filter((x) => x.status === "open").map((x) => x.id)), "accepted"); setCursor(null); }} className="underline">
                      Restliche {openCount} ungeprüft übernehmen
                    </button>
                  )}
                </div>
              </div>
            )}
            {!current && steps.length > 0 && (
              <div className="rounded-xl border-2 border-lawn bg-white p-3">
                <p className="font-semibold">✓ Alles geprüft</p>
                <p className="text-xs text-anthracite-light">
                  {accepted} übernommen, {steps.length - accepted} verworfen. Im nächsten Schritt können Sie alles noch anpassen.
                </p>
              </div>
            )}
            {steps.length > 0 && (
              <ol className="mt-3 space-y-1">
                {steps.map((g, i) => {
                  const st = stepStatus(g);
                  return (
                    <li key={g.key}>
                      <button
                        onClick={() => setCursor(g.key)}
                        className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs ${i === curIdx ? "bg-accent/15 font-semibold" : "hover:bg-white"}`}
                      >
                        <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-full text-[11px] text-white ${st === "accepted" ? "bg-lawn" : st === "discarded" ? "bg-black/35" : "border border-black/20 bg-white"}`}>
                          {st === "accepted" ? "✓" : st === "discarded" ? "✗" : ""}
                        </span>
                        <span className={`flex-1 ${st === "discarded" ? "line-through opacity-60" : ""}`}>
                          {g.items[0].type === "zone" ? "Mähfläche" : g.title}
                        </span>
                        {g.key !== "baeume" && <span className="text-anthracite-light">{fmt0.format(g.areaM2)} m²</span>}
                      </button>
                    </li>
                  );
                })}
              </ol>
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

export function TerrainSummary({ t }: { t: TerrainResult }) {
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
