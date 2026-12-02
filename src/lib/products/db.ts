import "server-only";
import type { Product } from "./types";

/** Platzhalter bis zum Admin-Bereich: liest Produkte aus PostgreSQL */
export async function listProductsFromDb(): Promise<Product[]> {
  return [];
}
