import type { Product } from "@/lib/products/types";

/**
 * Priorität eines Modells, im Admin als eine eindeutige Auswahl gepflegt.
 * Gespeichert im Feld salesPriority: 30 = Top, 20 = Bevorzugt, 0 = Normal (Standard), 1 = Nur wenn nötig.
 * Die Priorität reiht nur unter technisch passenden Modellen; ein ungeeignetes Modell wird nie dadurch empfohlen.
 */
export type PriorityLevel = "top" | "high" | "normal" | "last";

export const PRIORITY_OPTIONS: { level: PriorityLevel; label: string; rank: number }[] = [
  { level: "top", label: "1 – Top (immer zuerst)", rank: 3 },
  { level: "high", label: "2 – Bevorzugt", rank: 2 },
  { level: "normal", label: "3 – Normal", rank: 1 },
  { level: "last", label: "4 – Nur wenn nötig", rank: 0 },
];

export const PRIORITY_VALUE: Record<PriorityLevel, number> = { top: 30, high: 20, normal: 0, last: 1 };

export function priorityOf(salesPriority: number, salesMode: Product["salesMode"]): PriorityLevel {
  if (salesPriority >= 30) return "top";
  if (salesPriority >= 2 || salesMode === "preferred") return "high";
  if (salesPriority === 1) return "last";
  return "normal";
}

export const priorityRank = (p: Pick<Product, "salesPriority" | "salesMode">) => PRIORITY_OPTIONS.find((o) => o.level === priorityOf(p.salesPriority, p.salesMode))!.rank;
