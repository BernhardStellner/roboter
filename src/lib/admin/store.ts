import "server-only";
import { mkdir, readFile, rename, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { DEFAULT_INSTALLATION, type InstallationConfig } from "@/lib/pricing/installation";
import { DEFAULT_TRAVEL_CONFIG, type TravelPricingConfig } from "@/lib/pricing/travel";
import type { Product } from "@/lib/products/types";

/**
 * Einstellungen und Produktpflege von ROTH als JSON-Dateien im Datenverzeichnis (Docker-Volume).
 * Keine Datenbank, keine Kundendaten: hier liegen nur Stammdaten, die ROTH im Admin-Bereich pflegt.
 */
export const DATA_DIR = process.env.DATA_DIR || path.join(process.cwd(), "data");
const ADMIN_DIR = path.join(DATA_DIR, "admin");

export interface AdminSettings {
  installation: InstallationConfig;
  travel: TravelPricingConfig;
  /** Grundreserve auf die Mähfläche in % (mindestens 25) */
  reserveBasePercent: number;
}

export const DEFAULT_SETTINGS: AdminSettings = {
  installation: DEFAULT_INSTALLATION,
  travel: DEFAULT_TRAVEL_CONFIG,
  reserveBasePercent: 25,
};

/** Von ROTH änderbare Felder eines Produkts */
export const EDITABLE_FIELDS = ["active", "salesPriority", "salesMode", "priceCents", "installationCents", "articleNumber", "areaPerHourM2", "maxSlopePercent", "maxEdgeSlopePercent"] as const;
export type ProductOverride = Partial<Pick<Product, (typeof EDITABLE_FIELDS)[number]>> & { imageCredit?: string | null };

async function readJson<T>(name: string, fallback: T): Promise<T> {
  try {
    return JSON.parse(await readFile(path.join(ADMIN_DIR, name), "utf8")) as T;
  } catch {
    return fallback;
  }
}

/** atomar schreiben: erst temporäre Datei, dann umbenennen */
async function writeJson(name: string, data: unknown): Promise<void> {
  await mkdir(ADMIN_DIR, { recursive: true });
  const file = path.join(ADMIN_DIR, name);
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  await writeFile(tmp, JSON.stringify(data, null, 2), "utf8");
  await rename(tmp, file);
}

export async function getSettings(): Promise<AdminSettings> {
  const s = await readJson<Partial<AdminSettings>>("settings.json", {});
  return {
    installation: { ...DEFAULT_SETTINGS.installation, ...s.installation },
    travel: { ...DEFAULT_SETTINGS.travel, ...s.travel },
    reserveBasePercent: Math.max(25, s.reserveBasePercent ?? DEFAULT_SETTINGS.reserveBasePercent),
  };
}
export const saveSettings = (s: AdminSettings) => writeJson("settings.json", s);

export const getOverrides = () => readJson<Record<string, ProductOverride>>("product-overrides.json", {});
export const saveOverrides = (o: Record<string, ProductOverride>) => writeJson("product-overrides.json", o);

export const getCustomProducts = () => readJson<Product[]>("products-custom.json", []);
export const saveCustomProducts = (p: Product[]) => writeJson("products-custom.json", p);

// ---- Bilder ----
export const PRODUCT_IMAGE_DIR = path.join(DATA_DIR, "products");
export const IMAGE_TYPES: Record<string, string> = { ".jpg": "image/jpeg", ".png": "image/png", ".webp": "image/webp" };

/** hochgeladenes Produktbild (Datei und Änderungszeit) oder null */
export async function uploadedProductImage(id: string): Promise<{ file: string; type: string; mtime: number } | null> {
  if (!/^[a-z0-9-]+$/.test(id)) return null;
  for (const [ext, type] of Object.entries(IMAGE_TYPES)) {
    const file = path.join(PRODUCT_IMAGE_DIR, `${id}${ext}`);
    try {
      const s = await stat(file);
      return { file, type, mtime: s.mtimeMs };
    } catch {
      /* nächstes Format */
    }
  }
  return null;
}
