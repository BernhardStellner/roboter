import type { TravelCostResult } from "./travel";

/**
 * Unverbindliche Kostenschätzung für den Kunden. Alle Beträge brutto (inkl. 20 % USt) in Cent.
 * Netto/USt wird nur für Angebote ausgewiesen (siehe vatSplit).
 */

export interface EstimateInput {
  listPriceCents: number;
  /** ROTH-Aktionspreis, nur wenn im Aktionszeitraum gültig */
  promoPriceCents?: number | null;
  installationCents: number;
  requiredAccessories: { name: string; priceCents: number; qty: number }[];
  optionalAccessories: { name: string; priceCents: number; qty: number }[];
  travel: TravelCostResult;
}

export interface EstimateLine {
  key: string;
  label: string;
  amountCents: number | null;
  note?: string;
}

export interface Estimate {
  lines: EstimateLine[];
  /** Summe der bekannten Positionen */
  totalCents: number;
  /** false, wenn eine Position (z. B. Anfahrt) noch offen ist */
  complete: boolean;
}

export const ESTIMATE_DISCLAIMER =
  "Die angezeigten Preise stellen eine unverbindliche Kostenschätzung dar. Die technische Machbarkeit und das endgültige Angebot werden durch LET'S DOIT ROTH bestätigt.";

export function buildEstimate(i: EstimateInput): Estimate {
  const lines: EstimateLine[] = [];
  const robot = i.promoPriceCents != null && i.promoPriceCents < i.listPriceCents ? i.promoPriceCents : i.listPriceCents;
  lines.push({
    key: "robot",
    label: "Mähroboter",
    amountCents: robot,
    note: robot !== i.listPriceCents ? `Aktionspreis statt UVP ${formatEUR(i.listPriceCents)}` : undefined,
  });
  lines.push({ key: "installation", label: "Installation", amountCents: i.installationCents });
  for (const a of i.requiredAccessories) lines.push({ key: `req:${a.name}`, label: `${a.name}${a.qty > 1 ? ` × ${a.qty}` : ""} (erforderlich)`, amountCents: a.priceCents * a.qty });
  for (const a of i.optionalAccessories) lines.push({ key: `opt:${a.name}`, label: `${a.name}${a.qty > 1 ? ` × ${a.qty}` : ""} (optional)`, amountCents: a.priceCents * a.qty });

  let complete = true;
  if (i.travel.status === "calculated") {
    lines.push({
      key: "travel",
      label: "Anfahrt",
      amountCents: i.travel.amountCents,
      note: i.travel.free ? "Aktion: kostenlose Anfahrt" : `${fmtKm(i.travel.totalKm)} km (Hin- und Rückfahrt)`,
    });
  } else {
    complete = false;
    lines.push({
      key: "travel",
      label: "Anfahrt",
      amountCents: null,
      note: i.travel.status === "outside_area" ? "Außerhalb des Einsatzgebiets – wird individuell kalkuliert" : "wird noch kalkuliert",
    });
  }
  const totalCents = lines.reduce((s, l) => s + (l.amountCents ?? 0), 0);
  return { lines, totalCents, complete };
}

/** Österreichische USt: Normalsatz 20 %. Satz kommt in Produktion aus settings. */
export function vatSplit(grossCents: number, vatRatePercent = 20): { netCents: number; vatCents: number } {
  const netCents = Math.round((grossCents * 100) / (100 + vatRatePercent));
  return { netCents, vatCents: grossCents - netCents };
}

export function formatEUR(cents: number): string {
  return new Intl.NumberFormat("de-AT", { style: "currency", currency: "EUR" }).format(cents / 100);
}

function fmtKm(km: number): string {
  return new Intl.NumberFormat("de-AT", { maximumFractionDigits: 1 }).format(km);
}
