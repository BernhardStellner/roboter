/**
 * Anfahrtskosten – PricingEngine (Teil Anfahrt).
 *
 * Formel laut Vorgabe: einfache Straßenentfernung × 2 × Kilometersatz (brutto).
 * Alle Parameter kommen aus den Einstellungen (Tabelle pricing_rules), nicht aus dem Code.
 * Beträge werden intern in Cent (Integer) gerechnet, um Rundungsfehler zu vermeiden.
 */

export interface TravelPricingConfig {
  /** Kilometersatz brutto in Cent, z. B. 60 = 0,60 EUR */
  ratePerKmCents: number;
  /** Mindestanfahrtspauschale brutto in Cent (0 = keine) */
  minimumCents: number;
  /** Maximales Einsatzgebiet: einfache Strecke in km (null = unbegrenzt) */
  maxOneWayKm: number | null;
  /** Rundung des Endbetrags: auf ganze Cent, 10 Cent, 50 Cent oder ganze Euro */
  rounding: "cent" | "10cent" | "50cent" | "euro";
  /** Rundung der Kilometer vor der Berechnung: keine, auf 0,1 km oder ganze km aufrunden */
  kmRounding: "none" | "ceil_0_1" | "ceil_1";
  /** Aktion: Anfahrt kostenlos */
  freeTravel: boolean;
}

export const DEFAULT_TRAVEL_CONFIG: TravelPricingConfig = {
  ratePerKmCents: 60,
  minimumCents: 0,
  maxOneWayKm: null,
  rounding: "cent",
  kmRounding: "none",
  freeTravel: false,
};

export type TravelCostResult =
  | {
      status: "calculated";
      oneWayKm: number;
      totalKm: number;
      amountCents: number;
      appliedMinimum: boolean;
      free: boolean;
    }
  | { status: "pending"; reason: "routing_unavailable" | "no_address" }
  | { status: "outside_area"; oneWayKm: number; maxOneWayKm: number };

function roundKm(km: number, mode: TravelPricingConfig["kmRounding"]): number {
  switch (mode) {
    case "ceil_0_1":
      return Math.ceil(km * 10 - 1e-9) / 10;
    case "ceil_1":
      return Math.ceil(km - 1e-9);
    default:
      return km;
  }
}

function roundCents(c: number, mode: TravelPricingConfig["rounding"]): number {
  const step = mode === "10cent" ? 10 : mode === "50cent" ? 50 : mode === "euro" ? 100 : 1;
  return Math.round(c / step) * step;
}

/**
 * @param oneWayMeters Straßenentfernung (einfach) vom Routing-Dienst; null, wenn der Dienst nicht verfügbar war.
 *                     Es wird bewusst KEINE Luftlinie als Ersatz verwendet.
 */
export function calculateTravelCost(oneWayMeters: number | null, cfg: TravelPricingConfig = DEFAULT_TRAVEL_CONFIG): TravelCostResult {
  if (oneWayMeters === null || !Number.isFinite(oneWayMeters) || oneWayMeters < 0) {
    return { status: "pending", reason: "routing_unavailable" };
  }
  const oneWayKm = roundKm(oneWayMeters / 1000, cfg.kmRounding);
  if (cfg.maxOneWayKm !== null && oneWayKm > cfg.maxOneWayKm) {
    return { status: "outside_area", oneWayKm, maxOneWayKm: cfg.maxOneWayKm };
  }
  const totalKm = oneWayKm * 2;
  if (cfg.freeTravel) {
    return { status: "calculated", oneWayKm, totalKm, amountCents: 0, appliedMinimum: false, free: true };
  }
  let cents = roundCents(totalKm * cfg.ratePerKmCents, cfg.rounding);
  let appliedMinimum = false;
  if (cents < cfg.minimumCents) {
    cents = cfg.minimumCents;
    appliedMinimum = true;
  }
  return { status: "calculated", oneWayKm, totalKm, amountCents: cents, appliedMinimum, free: false };
}
