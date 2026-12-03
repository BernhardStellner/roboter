import type { LonLat } from "@/lib/geo/projection";

/**
 * Unternehmensdaten – Startwerte. In Produktion aus Tabelle organizations/settings (Admin: Unternehmensdaten).
 * Koordinate des Standorts per OpenStreetMap/Nominatim ermittelt (2026-12-02) – im Admin prüfen.
 */
export const COMPANY = {
  brand: "LET'S DOIT ROTH",
  legalName: "Eisen Roth Handels-GmbH",
  street: "Heidenreichsteiner Straße 27",
  postcode: "3830",
  city: "Waidhofen an der Thaya",
  country: "Österreich",
  email: "office@roth-wt.com",
  /** Empfänger der Planer-Anfragen (Versand über formsubmit.co, wie beim Biegekonfigurator) */
  inquiryEmail: "garten@roth-wt.com",
  website: "https://www.roth-wt.com",
  origin: [15.2771268, 48.8178658] as LonLat,
};
