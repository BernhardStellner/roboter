import type { PlanState, SlopeAnalysis, SlopeLevel } from "./usePlanState";

/** Planstand, auf den sich die Steigungsanalyse bezieht */
export function slopeKey(s: PlanState): string {
  const z = s.plan.zones.map((x) => JSON.stringify(x.polygon)).join(";");
  const o = s.plan.obstacles.filter((x) => x.confirmed || x.source === "user" || x.source === "staff").map((x) => JSON.stringify(x.polygon)).join(";");
  let h = 0;
  const str = `${z}#${o}`;
  for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) | 0;
  return `${s.plan.zones.length}:${h}`;
}

/** Auswahl für die Einschätzung durch den Kunden; percent = Steigung, mit der die Empfehlung rechnet */
export const SLOPE_LEVELS: { level: SlopeLevel; title: string; hint: string; percent: number }[] = [
  { level: "flat", title: "Eben bis leicht geneigt", hint: "kaum Gefälle", percent: 10 },
  { level: "hilly", title: "Leicht hügelig", hint: "spürbares Gefälle, gut begehbar", percent: 25 },
  { level: "steep", title: "Steil", hint: "Hang, anstrengend zu begehen", percent: 40 },
  { level: "verysteep", title: "Sehr steil", hint: "starker Hang", percent: 60 },
];

/**
 * Steigung, mit der Empfehlung, Anfrage und PDF rechnen: die Einschätzung des Kunden,
 * falls er korrigiert hat, sonst die erkannte Steigung.
 */
export function effectiveSlope(s: PlanState): { p95: number; max: number; edgeP95: number | null; corrected: (typeof SLOPE_LEVELS)[number] | null; detected: SlopeAnalysis | null } | null {
  const key = slopeKey(s);
  const sl = s.slope?.forKey === key ? s.slope : null;
  const o = s.slopeOverride?.forKey === key ? SLOPE_LEVELS.find((l) => l.level === s.slopeOverride!.level) ?? null : null;
  if (o) return { p95: o.percent, max: o.percent, edgeP95: null, corrected: o, detected: sl };
  if (!sl) return null;
  return { p95: sl.terrain.stats.p95Percent, max: sl.terrain.stats.maxPlausiblePercent, edgeP95: sl.edge.sampleCount ? sl.edge.p95Percent : null, corrected: null, detected: sl };
}

