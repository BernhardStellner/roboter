import { DEFAULT_INSTALLATION, type InstallationConfig } from "@/lib/pricing/installation";
import { DEFAULT_TRAVEL_CONFIG, type TravelPricingConfig } from "@/lib/pricing/travel";
import type { Product } from "@/lib/products/types";
import { DEFAULT_LEGAL, normalizeLegal, type LegalInfo } from "@/lib/config/legal";

/** Von ROTH im Admin gepflegte Einstellungen (liegen als /daten/einstellungen.json auf dem Webspace) */
export interface AdminSettings {
  installation: InstallationConfig;
  travel: TravelPricingConfig;
  /** Grundreserve auf die Mähfläche in % (mindestens 25) */
  reserveBasePercent: number;
  /** Reserve je Marke in % (fehlt = allgemeine Reserve) */
  reserveByBrand?: Record<string, number>;
  /** hochgeladenes Logo, z. B. "/daten/logo.png?v=…"; leer = Standardlogo */
  logo?: string | null;
  /** Impressumsangaben (Firmenbuch, UID, Kammer …) */
  legal?: LegalInfo;
}

export const DEFAULT_SETTINGS: AdminSettings = {
  installation: DEFAULT_INSTALLATION,
  travel: DEFAULT_TRAVEL_CONFIG,
  reserveBasePercent: 25,
  logo: null,
  legal: DEFAULT_LEGAL,
};

export function normalizeSettings(s: Partial<AdminSettings> | null | undefined): AdminSettings {
  return {
    installation: { ...DEFAULT_SETTINGS.installation, ...s?.installation },
    travel: { ...DEFAULT_SETTINGS.travel, ...s?.travel },
    reserveBasePercent: Math.max(25, s?.reserveBasePercent ?? DEFAULT_SETTINGS.reserveBasePercent),
    reserveByBrand: Object.fromEntries(Object.entries(s?.reserveByBrand ?? {}).filter(([, v]) => typeof v === "number" && v >= 0 && v <= 100)),
    logo: typeof s?.logo === "string" && s.logo.startsWith("/daten/") ? s.logo : null,
    legal: normalizeLegal(s?.legal),
  };
}

/** Von ROTH änderbare Felder eines Produkts */
export const EDITABLE_FIELDS = [
  "active",
  "salesPriority",
  "salesMode",
  "priceCents",
  "installationCents",
  "articleNumber",
  "areaPerHourM2",
  "maxSlopePercent",
  "maxEdgeSlopePercent",
] as const;
export type ProductOverride = Partial<Pick<Product, (typeof EDITABLE_FIELDS)[number]>> & {
  /** hochgeladenes Foto, z. B. "/daten/bilder/<id>.jpg?v=…" */
  image?: string | null;
  imageCredit?: string | null;
  /** im Admin gelöscht (Startdaten-Modelle bleiben im Code, werden aber nirgends mehr gezeigt) */
  deleted?: boolean;
};

/** Inhalt von /daten/produkte.json */
export interface ProductData {
  overrides: Record<string, ProductOverride>;
  custom: Product[];
}
