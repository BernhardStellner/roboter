/**
 * Impressum (§ 5 ECG, § 25 MedienG, § 14 UGB) – Felder, die ROTH im Admin pflegt.
 * Fehlende Angaben werden auf der Impressum-Seite deutlich als „bitte ergänzen“ markiert,
 * damit nichts Erfundenes online steht.
 */
export const LEGAL_FIELDS = [
  { key: "phone", label: "Telefon", hint: "z. B. 02842 52616" },
  { key: "management", label: "Geschäftsführung", hint: "Name(n) der Geschäftsführer" },
  { key: "companyRegister", label: "Firmenbuchnummer", hint: "z. B. FN 12345a" },
  { key: "registerCourt", label: "Firmenbuchgericht", hint: "z. B. Landesgericht Krems an der Donau" },
  { key: "vatId", label: "UID-Nummer", hint: "ATU…" },
  { key: "business", label: "Unternehmensgegenstand", hint: "z. B. Handel mit Eisenwaren, Werkzeug und Gartengeräten" },
  { key: "chamber", label: "Kammerzugehörigkeit", hint: "z. B. Wirtschaftskammer Niederösterreich" },
  { key: "authority", label: "Gewerbebehörde", hint: "z. B. Bezirkshauptmannschaft Waidhofen an der Thaya" },
  { key: "tradeLaw", label: "Berufsrecht", hint: "z. B. Gewerbeordnung, abrufbar unter www.ris.bka.gv.at" },
] as const;

export type LegalKey = (typeof LEGAL_FIELDS)[number]["key"];
export type LegalInfo = Partial<Record<LegalKey, string>>;

/** Startwerte, die Bernhard Stellner bereits genannt hat (2026-12-03) */
export const DEFAULT_LEGAL: LegalInfo = { phone: "02842 52616" };

export function normalizeLegal(l: unknown): LegalInfo {
  const out: LegalInfo = { ...DEFAULT_LEGAL };
  if (l && typeof l === "object") {
    for (const f of LEGAL_FIELDS) {
      const v = (l as Record<string, unknown>)[f.key];
      if (typeof v === "string") out[f.key] = v.trim().slice(0, 300);
    }
  }
  return out;
}

/** Datenquellen und Lizenzen, die im Planer, im Footer und im PDF genannt werden */
export const DATA_SOURCES = [
  { name: "basemap.at", use: "Luftbild (Orthofoto) und Hintergrundkarte", license: "CC BY 4.0", url: "https://basemap.at", credit: "Datenquelle: basemap.at", changes: "Ausschnitt, mit eingezeichneten Flächen überlagert" },
  { name: "BEV – Bundesamt für Eich- und Vermessungswesen", use: "Grundstücksgrenzen, Gebäude und Nutzungen (Digitale Katastralmappe)", license: "CC BY 4.0", url: "https://www.bev.gv.at", credit: "Kataster: © BEV", changes: "Ausschnitt, als Umriss dargestellt" },
  { name: "BEV – ALS-Höhenmodell 1 m", use: "Geländehöhen und Steigung, 3D-Gelände", license: "CC BY 4.0", url: "https://www.bev.gv.at", credit: "Höhenmodell: © BEV", changes: "Ausschnitt; daraus Steigung und 3D-Gelände berechnet" },
  { name: "OpenStreetMap-Mitwirkende", use: "Adresssuche (über Photon) und Anfahrtsstrecke (über OSRM)", license: "ODbL 1.0", url: "https://www.openstreetmap.org/copyright", credit: "© OpenStreetMap-Mitwirkende", changes: "" },
] as const;

export const SOURCES_SHORT = "Luftbild und Karte: basemap.at (CC BY 4.0) · Kataster und Höhenmodell: BEV (CC BY 4.0) · Adressen und Strecken: © OpenStreetMap-Mitwirkende (ODbL)";
