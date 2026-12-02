import "server-only";
import { PRODUCT_CATALOG } from "./catalog";
import type { Product } from "./types";

/**
 * Produktquelle für Empfehlung und Kalkulation.
 * Ohne Datenbank (Vorschau, Entwicklung) gelten die Startdaten aus catalog.ts.
 * Mit Datenbank liefert der Admin-Bereich die von ROTH gepflegten Werte (Preise, Verfügbarkeit, Priorität).
 */
export async function listProducts(): Promise<Product[]> {
  if (process.env.DATABASE_URL) {
    try {
      const { listProductsFromDb } = await import("./db");
      const rows = await listProductsFromDb();
      if (rows.length) return rows;
    } catch (e) {
      console.error("Produktdatenbank nicht erreichbar, verwende Startdaten", e);
    }
  }
  return PRODUCT_CATALOG;
}
