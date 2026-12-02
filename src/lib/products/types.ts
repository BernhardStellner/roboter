/**
 * Produktdaten für Empfehlung und Kalkulation.
 *
 * Grundsätze:
 *  - nur reale Modelle aus offiziellen Herstellerquellen, mit Quelle und Abrufdatum
 *  - unbekannte Werte sind null und werden als „unbekannt“ angezeigt, nie mit Annahmen gefüllt
 *  - Status „unverified“, bis ROTH die Werte im Admin-Bereich bestätigt hat
 *  - Preise: österreichische UVP mit AT-Quelle; ROTH kann sie im Admin überschreiben (Preise anderer Märkte werden nicht übernommen)
 *  - keine Herstellertexte, -bilder oder -logos
 */

export type Navigation =
  /** Begrenzungskabel */
  | "wire"
  /** Satellitennavigation mit Korrekturdaten (RTK, EPOS, EFLS …) */
  | "rtk"
  /** Kamera/KI ohne Begrenzungskabel */
  | "vision";

export type SpecStatus = "verified" | "unverified";

export interface ProductSource {
  url: string;
  /** Abrufdatum ISO */
  retrievedAt: string;
  /** Markt der Quelle (Werte können je Land abweichen) */
  market: string;
  note?: string;
}

export interface Product {
  id: string;
  manufacturer: string;
  model: string;
  articleNumber: string | null;
  /** Navigationsarten, die das Modell nutzen kann */
  navigation: Navigation[];
  /** empfohlene/maximale Rasenfläche laut Hersteller in m² */
  maxAreaM2: number | null;
  /** maximale Steigung in der Fläche in % */
  maxSlopePercent: number | null;
  /** maximale Steigung am Rand/an der Begrenzung in % */
  maxEdgeSlopePercent: number | null;
  cutWidthCm: number | null;
  cutHeightMm: [number, number] | null;
  noiseDb: number | null;
  /** mehrere getrennte Zonen verwaltbar */
  multiZone: boolean | null;
  /** Hinderniserkennung: Kamera, Radar, Ultraschall, keine */
  obstacleDetection: "camera" | "radar" | "ultrasonic" | "none" | null;
  /** braucht eigene Referenzstation/Antenne im Garten */
  needsReferenceStation: boolean | null;
  sources: ProductSource[];
  /** Hinweise zu Unstimmigkeiten in den Quellen */
  notes?: string[];
  status: SpecStatus;
  // ---- von ROTH gepflegt (Admin) ----
  active: boolean;
  /** Verkaufspriorität (nur Rangfolge unter technisch geeigneten Modellen) */
  salesPriority: number;
  salesMode: "normal" | "preferred" | "clearance" | "do_not_recommend" | "unavailable";
  /** Bruttopreis in Cent, null = Preis auf Anfrage */
  priceCents: number | null;
  /** Installation brutto in Cent, null = Standardpauschale aus den Einstellungen */
  installationCents: number | null;
  /** Flächenleistung in m² pro Stunde inkl. Ladepausen (für die theoretische Mähzeit), null = unbekannt */
  areaPerHourM2?: number | null;
  /** woraus die Flächenleistung abgeleitet ist */
  areaPerHourBasis?: string | null;
  /** Produktfoto (vom Server gesetzt: Upload im Admin oder Herstellerfoto) */
  image?: { src: string; credit: string | null } | null;
  /** im Admin angelegtes Produkt (nicht aus den Startdaten) */
  custom?: boolean;
}
