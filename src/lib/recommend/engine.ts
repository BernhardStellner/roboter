import { priorityRank } from "./priority";
import type { Product } from "@/lib/products/types";

/**
 * Empfehlungslogik (deterministisch).
 *
 * Ablauf je Modell:
 *  1. Ausschlüsse (Stufe D): Fläche größer als Herstellerangabe, Steigung der Fläche (95-%-Wert) über Herstellerangabe.
 *  2. Einschränkungen (Stufe C): knappe Kapazität, einzelne zu steile Stellen, Rand zu steil, unbekannte Werte,
 *     mehrere Zonen ohne Zonenverwaltung, viele Bäume bei reiner Satellitennavigation.
 *  3. Geeignete Modelle werden nach Punkten gereiht. Verkaufspriorität wirkt NUR innerhalb der geeigneten Modelle
 *     und kann nie einen technischen Ausschluss aufheben.
 *  4. Stufe A = bestes geeignetes Modell, das zu den Wünschen passt; Stufe B = weitere geeignete Modelle.
 *
 * Alle Schwellen stehen in RECOMMEND_RULES und kommen in Produktion aus der Tabelle recommendation_rules.
 */
export const RECOMMEND_RULES = {
  /** Kapazitätsreserve in % auf die Netto-Mähfläche */
  reserveBasePercent: 25,
  /** Grundreserve je Marke (Hersteller → %), überschreibt reserveBasePercent */
  reserveByBrand: {} as Record<string, number>,
  /** Zuschlag bei vielen Hindernissen (verwinkelte Fläche) */
  reserveComplexPercent: 10,
  complexObstacleCount: 8,
  /** Zuschlag je weiterer Zone */
  reservePerExtraZonePercent: 5,
  /** ab so vielen Bäumen wird bei reiner Satellitennavigation auf Empfangsprobleme hingewiesen */
  manyTrees: 5,
  /** ideale Auslastung (Fläche / Herstellerangabe) */
  idealUtilization: [0.4, 0.85] as [number, number],
  /** Anzahl Alternativen (Stufe B) */
  alternatives: 3,
  weights: { area: 35, terrain: 30, wishes: 20, sales: 15 },
  /** Modelle ab dieser Steigfähigkeit gelten als Allrad/Steilhang-Modelle … */
  steepModelPercent: 60,
  /** … und rücken nur nach vorne, wenn der Garten mindestens so steil ist */
  steepNeedPercent: 40,
};

export type Stage = "A" | "B" | "C" | "D";
export type Risk = "green" | "yellow" | "red";

export interface RecommendInput {
  netMowingM2: number;
  zoneCount: number;
  /** Steigung der Mähfläche in %, null = unbekannt */
  slopeP95: number | null;
  slopeMax: number | null;
  edgeSlopeP95: number | null;
  obstacleCount: number;
  treeCount: number;
  /** leer = keine Präferenz */
  manufacturers: string[];
  wirePreference: "wire" | "wireless" | "any";
}

export interface Evaluation {
  product: Product;
  stage: Stage;
  risk: Risk;
  score: number;
  /** Auslastung der Herstellerangabe inkl. Reserve */
  utilization: number | null;
  /** Gründe für Ausschluss (D) */
  exclusions: string[];
  /** Einschränkungen und Hinweise (C, bzw. Hinweise bei A/B) */
  warnings: string[];
  /** Pluspunkte für den Kunden */
  pros: string[];
  matchesWishes: boolean;
  /** angewandte Reserve in % (je Marke) */
  reservePercent: number;
}

export interface Recommendation {
  requiredAreaM2: number;
  reservePercent: number;
  /** Gesamtbewertung des Gartens */
  risk: Risk;
  riskText: string;
  primary: Evaluation | null;
  alternatives: Evaluation[];
  restricted: Evaluation[];
  excluded: Evaluation[];
  /** keine Modelle der gewünschten Hersteller geeignet → Hinweis */
  wishNotMet: boolean;
}

export type RecommendRules = typeof RECOMMEND_RULES;

const f0 = (v: number) => new Intl.NumberFormat("de-AT", { maximumFractionDigits: 0 }).format(v);

export function reservePercent(i: Pick<RecommendInput, "zoneCount" | "obstacleCount">, r: RecommendRules = RECOMMEND_RULES, manufacturer?: string): number {
  const base = manufacturer != null && r.reserveByBrand?.[manufacturer] != null ? r.reserveByBrand[manufacturer] : r.reserveBasePercent;
  return base + (i.obstacleCount >= r.complexObstacleCount ? r.reserveComplexPercent : 0) + Math.max(0, i.zoneCount - 1) * r.reservePerExtraZonePercent;
}

function wireless(p: Product) {
  return p.navigation.some((n) => n !== "wire");
}

export function evaluate(p: Product, i: RecommendInput, r = RECOMMEND_RULES): Evaluation {
  const exclusions: string[] = [];
  const warnings: string[] = [];
  const pros: string[] = [];
  const reserve = reservePercent(i, r, p.manufacturer);
  const required = i.netMowingM2 * (1 + reserve / 100);

  // --- Fläche
  let utilization: number | null = null;
  if (p.maxAreaM2 == null) warnings.push("Flächenleistung unbekannt");
  else {
    utilization = required / p.maxAreaM2;
    if (i.netMowingM2 > p.maxAreaM2) exclusions.push(`Mähfläche ${f0(i.netMowingM2)} m² größer als Herstellerangabe ${f0(p.maxAreaM2)} m²`);
    else if (required > p.maxAreaM2) warnings.push(`Kapazität knapp: mit ${reserve} % Reserve werden ${f0(required)} m² benötigt`);
    else if (utilization <= r.idealUtilization[1]) pros.push(`Ausreichend Reserve (${f0(p.maxAreaM2)} m² laut Hersteller)`);
  }

  // --- Gelände
  if (p.maxSlopePercent == null) warnings.push("Steigfähigkeit laut Hersteller unbekannt");
  else if (i.slopeP95 != null) {
    if (i.slopeP95 > p.maxSlopePercent) exclusions.push(`Steigung ${f0(i.slopeP95)} % über Herstellerangabe ${f0(p.maxSlopePercent)} %`);
    else if (i.slopeMax != null && i.slopeMax > p.maxSlopePercent) warnings.push(`Einzelne Stellen bis ${f0(i.slopeMax)} % – Herstellerangabe ${f0(p.maxSlopePercent)} %`);
    else if (p.maxSlopePercent - (i.slopeMax ?? i.slopeP95) >= 10) pros.push(`Steigung unkritisch (bis ${f0(p.maxSlopePercent)} %)`);
  } else warnings.push("Steigung des Gartens unbekannt – wird bei der Besichtigung geprüft");
  if (p.maxEdgeSlopePercent != null && i.edgeSlopeP95 != null && i.edgeSlopeP95 > p.maxEdgeSlopePercent) {
    warnings.push(`Rand bis ${f0(i.edgeSlopeP95)} % – am Rand schafft das Modell laut Hersteller ${f0(p.maxEdgeSlopePercent)} %`);
  }

  // --- Zonen und Navigation
  if (i.zoneCount > 1) {
    if (p.multiZone === false) warnings.push("Mehrere Mähzonen, Modell ohne Zonenverwaltung");
    else if (p.multiZone) pros.push("Mehrere Zonen verwaltbar");
  }
  const onlyRtk = p.navigation.length > 0 && p.navigation.every((n) => n === "rtk");
  if (onlyRtk && i.treeCount >= r.manyTrees) warnings.push(`${i.treeCount} Bäume: Satellitenempfang unter Kronen vor Ort prüfen`);
  if (p.navigation.includes("vision")) pros.push("Kamera erkennt Hindernisse");
  if (wireless(p)) pros.push("Kein Begrenzungskabel nötig");

  // --- Wünsche
  const mfOk = !i.manufacturers.length || i.manufacturers.includes(p.manufacturer);
  const wireOk = i.wirePreference === "any" || (i.wirePreference === "wireless" ? wireless(p) : p.navigation.includes("wire"));
  const matchesWishes = mfOk && wireOk;

  // --- Bewertung
  const stage: Stage = exclusions.length ? "D" : warnings.length ? "C" : "B";
  let score = 0;
  if (stage !== "D") {
    const w = r.weights;
    // Fläche: ideal im Bereich idealUtilization; zu groß dimensioniert kostet Punkte (Preis), zu knapp ebenso
    if (utilization != null) {
      const [lo, hi] = r.idealUtilization;
      const fit = utilization > hi ? Math.max(0, 1 - (utilization - hi) / (1 - hi + 1e-9)) : utilization < lo ? Math.max(0.2, utilization / lo) : 1;
      score += w.area * fit;
    }
    // Gelände: passt oder passt nicht – mehr Steigfähigkeit als nötig bringt keine Punkte
    if (p.maxSlopePercent != null && i.slopeP95 != null) score += w.terrain;
    // Allrad/Steilhang-Modelle nur vorne, wenn die Steigung es verlangt
    const steepNeed = Math.max(i.slopeP95 ?? 0, i.slopeMax ?? 0);
    if (p.maxSlopePercent != null && p.maxSlopePercent >= r.steepModelPercent && steepNeed < r.steepNeedPercent) score -= w.terrain;
    score += w.wishes * ((mfOk ? 0.5 : 0) + (wireOk ? 0.5 : 0));
    if (p.salesMode === "clearance") score += w.sales * 0.5;
  }
  const risk: Risk = stage === "D" ? "red" : stage === "C" ? "yellow" : "green";
  return { product: p, stage, risk, score: Math.round(score * 10) / 10, utilization, exclusions, warnings, pros, matchesWishes, reservePercent: reserve };
}

export function recommend(products: Product[], i: RecommendInput, r = RECOMMEND_RULES): Recommendation {
  // nicht verkaufbare Modelle gar nicht erst anzeigen
  const offered = products.filter((p) => p.active && p.salesMode !== "unavailable" && p.salesMode !== "do_not_recommend");
  const evals = offered.map((p) => evaluate(p, i, r));
  // Reihung: 1. Priorität aus dem Admin, 2. technische Eignung (Punkte), 3. günstigerer Preis
  const price = (e: Evaluation) => e.product.priceCents ?? Infinity;
  const byScore = (a: Evaluation, b: Evaluation) =>
    priorityRank(b.product) - priorityRank(a.product) || b.score - a.score || price(a) - price(b) || a.product.id.localeCompare(b.product.id);

  const suitable = evals.filter((e) => e.stage === "B").sort((a, b) => Number(b.matchesWishes) - Number(a.matchesWishes) || byScore(a, b));
  const wishSuitable = suitable.filter((e) => e.matchesWishes);
  const primary = (wishSuitable[0] ?? suitable[0]) ? { ...(wishSuitable[0] ?? suitable[0]), stage: "A" as Stage } : null;
  // Wünsche (Hersteller, Kabel/kabellos) sind Filter: passt mindestens ein Modell, werden nur passende gezeigt
  const pool = wishSuitable.length ? wishSuitable : suitable;
  const alternatives = pool.filter((e) => e.product.id !== primary?.product.id).slice(0, r.alternatives);
  const restrictedAll = evals.filter((e) => e.stage === "C").sort((a, b) => Number(b.matchesWishes) - Number(a.matchesWishes) || byScore(a, b));
  const restrictedWish = restrictedAll.filter((e) => e.matchesWishes);
  const restricted = wishSuitable.length || restrictedWish.length ? restrictedWish : restrictedAll;
  const excluded = evals.filter((e) => e.stage === "D").sort((a, b) => Number(b.matchesWishes) - Number(a.matchesWishes) || (b.product.maxAreaM2 ?? 0) - (a.product.maxAreaM2 ?? 0));

  let risk: Risk, riskText: string;
  if (primary) {
    risk = "green";
    riskText = "Ihr Garten ist gut für einen Mähroboter geeignet.";
  } else if (restricted.length) {
    risk = "yellow";
    riskText = "Ein Mähroboter ist möglich, aber mit Einschränkungen. Wir empfehlen eine Besichtigung vor Ort.";
  } else {
    risk = "red";
    riskText = "Für diese Fläche passt laut Herstellerangaben keines der Modelle. Wir beraten Sie gerne persönlich.";
  }
  // Reserve der Empfehlung (Marke des empfohlenen Modells), sonst allgemeine Reserve
  const reserve = primary?.reservePercent ?? reservePercent(i, r);
  return {
    requiredAreaM2: i.netMowingM2 * (1 + reserve / 100),
    reservePercent: reserve,
    risk,
    riskText,
    primary,
    alternatives,
    restricted,
    excluded,
    wishNotMet: Boolean(primary && !primary.matchesWishes),
  };
}
