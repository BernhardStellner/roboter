import type { Navigation, Product, ProductSource } from "./types";

/**
 * Start-Produktdaten. Technische Werte von den offiziellen Herstellerseiten, abgerufen am 02.12.2026.
 * Alle Einträge haben Status „unverified“, bis ROTH sie im Admin-Bereich prüft.
 * Preise: österreichische UVP (inkl. 20 % USt) laut den AT-Seiten der Hersteller, bei Segway Navimow laut toolking.at
 * (Streichpreis = UVP), alle abgerufen am 02.12.2026. Aktionspreise werden nicht übernommen. ROTH kann alles im Admin überschreiben.
 * Installationskosten bleiben leer (nach Besichtigung).
 * Es werden nur Zahlenwerte übernommen, keine Texte, Bilder oder Logos der Hersteller.
 */
const D = "2026-12-02";
const src = (url: string, market: string, note?: string): ProductSource => ({ url, retrievedAt: D, market, note });

const HQ_GUIDE = src("https://www.husqvarna.com/uk/learn-and-discover/comparison-guide/", "UK", "Vergleichsübersicht");
const KRESS_NOTE = "Fläche = empfohlene Fläche bei Mähen alle 48 h; Herstellerangabe zur Maximalfläche (alle 72 h) liegt höher";
const NAVIMOW_NOTE = "Fläche/Steigung laut Händlerangabe toolking.at; beim Hersteller gegenprüfen";
const HQ_AT = (slug: string) => src(`https://www.husqvarna.com/at/maehroboter/${slug}/`, "AT", "UVP");
const GA_AT = (path: string) => src(`https://www.gardena.com/at/produkte/rasenpflege/maehroboter/${path}`, "AT", "UVP und technische Daten");
const KR_AT = (slug: string) => src(`https://www.kress.com/de-at/${slug}/`, "AT", "UVP");
const KR_SEASON = src("https://www.kress.com/de-at/angebote-und-aktionen/maehroboter-saisonabschluss-angebote/", "AT", "UVP (regulärer Preis)");
const KR_PAGE: Record<string, string> = {
  KR101E: "der-kompakte-kress-mission-nano-maehroboter-bewaeltigt-rasenflaechen-bis-zu-1-000-m%c2%b2-kr101e",
  KR120E: "der-kress-mission-maehroboter-bewaeltigt-rasenflaechen-bis-zu-1-500-m%c2%b2-kr120e",
  KR121E: "der-kress-mission-maehroboter-bewaeltigt-rasenflaechen-bis-zu-1-500-m%c2%b2-mit-oas-kr121e",
  KR122E: "der-kress-mission-maehroboter-bewaeltigt-rasenflaechen-bis-zu-2-000-m%c2%b2-mit-oas-obstacle-avoidance-system-kr122e",
  KR123E: "der-kress-mission-maehroboter-bewaeltigt-rasenflaechen-bis-zu-2-500-m%c2%b2-mit-oas-obstacle-avoidance-system-kr123e",
  KR133E: "der-kress-mission-mega-maehroboter-bewaeltigt-rasenflaechen-bis-zu-4-400-m%c2%b2-mit-oas-obstacle-avoidance-system-kr133e",
  KR136E: "der-kress-mission-mega-maehroboter-bewaeltigt-rasenflaechen-bis-zu-6-500-m%c2%b2-mit-oas-obstacle-avoidance-system-kr136e",
  KR250E: "kress-eyepilot-rtk%e2%81%bf-500-m%c2%b2-maehroboter-kr250e",
  KR260E: "kress-eyepilot-rtk%e2%81%bf-700-m%c2%b2-maehroboter-mit-zerotrim-kr260e",
  KR251E: "kress-eyepilot-rtk%e2%81%bf-1000-m%c2%b2-maehroboter-kr251e",
  KR261E: "kress-eyepilot-rtk%e2%81%bf-1000-m%c2%b2-maehroboter-mit-zerotrim-kr261e",
  KR271E: "kress-eyepilot-rtk%e2%81%bf-1500-m%c2%b2-maehroboter-mit-zerotrim-integriertem-4g-kr271e",
  KR273E: "kress-eyepilot-rtk%e2%81%bf-3000-m%c2%b2-maehroboter-mit-zerotrim-integriertem-4g-kr273e",
  KR274E: "kress-eyepilot-rtk%e2%81%bf-10000-m%c2%b2-maehroboter-mit-zerotrim-kr274e",
};
const krPage = (model: string) => KR_AT(KR_PAGE[model.match(/KR\d+E/)![0]]);
const TK = (slug: string) => src(`https://toolking.at/products/${slug}`, "AT", "UVP = Streichpreis");

type Spec = Omit<Product, "id" | "status" | "active" | "salesPriority" | "salesMode" | "priceCents" | "installationCents" | "articleNumber" | "notes" | "obstacleDetection" | "needsReferenceStation" | "multiZone" | "noiseDb" | "maxEdgeSlopePercent" | "cutWidthCm" | "cutHeightMm"> &
  Partial<Pick<Product, "articleNumber" | "notes" | "obstacleDetection" | "needsReferenceStation" | "multiZone" | "noiseDb" | "maxEdgeSlopePercent" | "cutWidthCm" | "cutHeightMm" | "active">> & {
    /** österreichische UVP in Euro (brutto), null = unbekannt */
    uvp?: number | null;
  };

function p({ uvp = null, active = true, ...s }: Spec): Product {
  const id = `${s.manufacturer}-${s.model}`.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return {
    articleNumber: null,
    maxEdgeSlopePercent: null,
    noiseDb: null,
    cutWidthCm: null,
    cutHeightMm: null,
    multiZone: null,
    obstacleDetection: null,
    needsReferenceStation: null,
    ...s,
    id,
    status: "unverified",
    active,
    salesPriority: 0,
    salesMode: "normal",
    priceCents: uvp == null ? null : Math.round(uvp * 100),
    installationCents: null,
  };
}

const W: Navigation[] = ["wire"];
const RTK: Navigation[] = ["rtk"];

const CATALOG_BASE: Product[] = [
  // ---------------- Husqvarna (AT-Sortiment) ----------------
  p({
    manufacturer: "Husqvarna", model: "Automower 430V NERA", articleNumber: "970 82 01-30", navigation: ["vision", "rtk"], uvp: 4499,
    maxAreaM2: 4800, maxSlopePercent: 50, maxEdgeSlopePercent: 25, cutWidthCm: 24, cutHeightMm: [20, 60], noiseDb: 56, multiZone: true, obstacleDetection: "camera", needsReferenceStation: false,
    sources: [HQ_AT("automower-430v-nera"), src("https://www.husqvarna.com/uk/robotic-lawn-mowers/automower-430v-nera/", "UK"), HQ_GUIDE],
    notes: ["EPOS-Referenzstation optional", "Bei unregelmäßigem Mähmuster 3.200 m²"],
  }),
  p({
    manufacturer: "Husqvarna", model: "Automower 450V NERA", articleNumber: "970 82 02-30", navigation: ["vision", "rtk"], uvp: 5799,
    maxAreaM2: 7500, maxSlopePercent: 50, maxEdgeSlopePercent: 25, cutWidthCm: 24, cutHeightMm: [20, 60], obstacleDetection: "camera",
    sources: [HQ_AT("automower-450v-nera"), HQ_GUIDE],
  }),
  p({
    manufacturer: "Husqvarna", model: "Automower 320 NERA", articleNumber: "970 81 98-12", navigation: ["wire", "rtk"], uvp: 2999,
    maxAreaM2: 3300, maxSlopePercent: 50, maxEdgeSlopePercent: 25, cutWidthCm: 24, cutHeightMm: [20, 60], noiseDb: 58, multiZone: true, obstacleDetection: "none",
    sources: [HQ_AT("automower-320nera"), src("https://husqvarna.com/uk/robotic-lawn-mowers/automower-320nera-with-husqvarna-epos", "UK")],
    notes: ["UVP vom 02.12.2026, Herstellerseite zeigt derzeit keinen Preis", "In AT als Kabelversion; kabelfrei mit EPOS-Plug-in und Referenzstation (Zubehör)", "Bei unregelmäßigem Mähmuster 2.200 m²"],
  }),
  p({
    manufacturer: "Husqvarna", model: "Automower 435X AWD NERA mit EPOS", articleNumber: "970 74 52-12", navigation: ["rtk", "wire"], uvp: 6299,
    maxAreaM2: 3500, maxSlopePercent: 70, maxEdgeSlopePercent: 50, cutWidthCm: 22, cutHeightMm: [30, 70], noiseDb: 60, multiZone: true, obstacleDetection: "ultrasonic", needsReferenceStation: true,
    sources: [HQ_AT("automower-435x-awd-nera-mit-kabelloser-epos-technologie"), src("https://husqvarna.com/ie/robotic-lawn-mowers/automower-435x-awd-nera-with-wire-free-technology", "IE")],
    notes: ["Allradantrieb", "Mit systematischem Mähen laut Hersteller 5.000 m²"],
  }),
  p({
    manufacturer: "Husqvarna", model: "Automower 310E NERA", articleNumber: "970 81 97-12", navigation: ["rtk", "wire"], uvp: 2199,
    maxAreaM2: 1500, maxSlopePercent: 30, maxEdgeSlopePercent: 20, cutWidthCm: 22, cutHeightMm: [20, 55], noiseDb: 60, multiZone: true, obstacleDetection: "none", needsReferenceStation: true,
    sources: [HQ_AT("automower-310e-nera"), src("https://www.husqvarna.com/uk/robotic-lawn-mowers/automower-310e-nera-with-husqvarna-epos/", "UK")],
    notes: ["EPOS-Plug-in und Referenzstation im Lieferumfang", "Begrenzung per Kabel oder virtuell", "UVP regulär; zeitweise Aktionspreis € 1.499"],
  }),
  p({
    manufacturer: "Husqvarna", model: "Automower 305E NERA", articleNumber: "970 81 96-30", navigation: ["rtk", "wire"], uvp: 1799,
    maxAreaM2: 900, maxSlopePercent: 30, maxEdgeSlopePercent: 20, cutWidthCm: 22, cutHeightMm: [20, 55], obstacleDetection: "none",
    sources: [HQ_AT("automower-305e-nera"), HQ_GUIDE],
  }),
  p({
    manufacturer: "Husqvarna", model: "Automower 312V", articleNumber: "970 83 11-12", navigation: ["vision"], uvp: 1799,
    maxAreaM2: 1200, maxSlopePercent: 40, maxEdgeSlopePercent: 15, cutWidthCm: 22, cutHeightMm: [20, 50], obstacleDetection: "camera",
    sources: [HQ_AT("automower-312v"), HQ_GUIDE],
  }),
  p({
    manufacturer: "Husqvarna", model: "Automower 315 Mark II", navigation: W, uvp: 1349,
    maxAreaM2: 1500, maxSlopePercent: 40, maxEdgeSlopePercent: 15, cutWidthCm: 22, cutHeightMm: [20, 50], obstacleDetection: "none",
    sources: [HQ_AT("automower-315-mark-ii"), HQ_GUIDE], notes: ["Set mit Installations-Kit ab € 2.049"],
  }),
  p({
    manufacturer: "Husqvarna", model: "Automower 305", articleNumber: "967 97 40-12", navigation: W, uvp: 1049,
    maxAreaM2: 600, maxSlopePercent: 40, maxEdgeSlopePercent: 15, cutWidthCm: 22, cutHeightMm: [20, 50], obstacleDetection: "none",
    sources: [HQ_AT("automower-305"), HQ_GUIDE],
  }),
  p({
    manufacturer: "Husqvarna", model: "Automower Aspire R6V", articleNumber: "970 84 08-12", navigation: ["vision"], uvp: 1099,
    maxAreaM2: 600, maxSlopePercent: 40, maxEdgeSlopePercent: 15, cutWidthCm: 22, cutHeightMm: [20, 50], obstacleDetection: "camera",
    sources: [HQ_AT("automower-aspire-r6v"), HQ_GUIDE],
  }),
  p({
    manufacturer: "Husqvarna", model: "Automower Aspire R4", articleNumber: "970 56 85-12", navigation: W, uvp: 899,
    maxAreaM2: 400, maxSlopePercent: 25, maxEdgeSlopePercent: 10, cutWidthCm: 16, cutHeightMm: [20, 45], obstacleDetection: "none",
    sources: [HQ_AT("automower-aspire-r4"), HQ_GUIDE],
  }),

  // ---------------- Segway Navimow (Preise und Eckdaten: toolking.at) ----------------
  p({
    manufacturer: "Segway Navimow", model: "X315E", articleNumber: "AA.12.03.02.0001", navigation: ["rtk", "vision"], uvp: 2299,
    maxAreaM2: 1500, maxSlopePercent: 50, obstacleDetection: "camera",
    sources: [TK("segway-navimow-x315e-maehroboter"), src("https://navimow.segway.com/pages/navimow-x3-specs", "INT")],
    notes: [NAVIMOW_NOTE],
  }),
  p({
    manufacturer: "Segway Navimow", model: "X420E AWD", articleNumber: "AA.12.06.05.0004", navigation: ["rtk", "vision"], uvp: 2499,
    maxAreaM2: 2000, maxSlopePercent: 84, cutWidthCm: 43, obstacleDetection: "camera",
    sources: [TK("segway-navimow-x420e-awd-maehroboter")],
    notes: [NAVIMOW_NOTE, "Allradantrieb"],
  }),
  p({
    manufacturer: "Segway Navimow", model: "H215E", articleNumber: "AA.12.05.03.0001", navigation: ["rtk", "vision"], uvp: 2249,
    maxAreaM2: 1500, maxSlopePercent: 45, obstacleDetection: "camera", needsReferenceStation: false,
    sources: [TK("segway-navimow-h215e-maehroboter")],
    notes: [NAVIMOW_NOTE, "LiDAR + RTK + Kamera, ohne Antenne", "Steigung laut toolking.at"],
  }),
  p({
    manufacturer: "Segway Navimow", model: "H210E", articleNumber: "AA.12.05.01.0001", navigation: ["rtk", "vision"], uvp: 1949,
    maxAreaM2: 1000, maxSlopePercent: 45, obstacleDetection: "camera", needsReferenceStation: false,
    sources: [TK("segway-navimow-h210e-maehroboter")],
    notes: [NAVIMOW_NOTE, "LiDAR + RTK + Kamera, ohne Antenne", "Steigung laut toolking.at"],
  }),
  p({
    manufacturer: "Segway Navimow", model: "i210E AWD", articleNumber: "AA.12.07.03.0001", navigation: ["rtk", "vision"], uvp: 1199,
    maxAreaM2: 1000, maxSlopePercent: 45, obstacleDetection: "camera", needsReferenceStation: false,
    sources: [TK("segway-navimow-i210e-awd-maehroboter")],
    notes: [NAVIMOW_NOTE, "Netz-RTK + Kamera, Allradantrieb"],
  }),

  // ---------------- Kress (AT-Sortiment, RTKn) ----------------
  p({
    manufacturer: "Kress", model: "RTKn KR160E", navigation: RTK, uvp: 799,
    maxAreaM2: 600, maxSlopePercent: 40, cutWidthCm: 20, noiseDb: 59,
    sources: [KR_AT("kress-rtk%e2%81%bf-600-m%c2%b2-maehroboter-kr160e")], notes: [KRESS_NOTE],
  }),
  p({
    manufacturer: "Kress", model: "RTKn KR171E", navigation: RTK, uvp: 1699, obstacleDetection: "camera",
    maxAreaM2: 1500, maxSlopePercent: 40, cutWidthCm: 20, noiseDb: 59,
    sources: [KR_SEASON, KR_AT("kress-rtk%e2%81%bf-1-500-m%c2%b2-rasenmaehroboter-mit-oas-obstacle-avoidance-system-kr171e")], notes: [KRESS_NOTE],
  }),
  p({
    manufacturer: "Kress", model: "RTKn KR172E", navigation: RTK, uvp: 1699,
    maxAreaM2: 2000, maxSlopePercent: 40, cutWidthCm: 20, cutHeightMm: [30, 60], noiseDb: 59, multiZone: true, obstacleDetection: "none", needsReferenceStation: false,
    sources: [KR_AT("kress-rtk%E2%81%BF-maehroboter-fuer-2-000-m%C2%B2-kr172e"), src("https://www.kress.com/en-ie/?p=1291951", "IE")],
    notes: [KRESS_NOTE, "Variante KR172E.A mit Hinderniserkennung: UVP € 1.899"],
  }),
  p({
    manufacturer: "Kress", model: "RTKn KR174E", navigation: RTK, uvp: 2999, obstacleDetection: "camera",
    maxAreaM2: 5000, maxSlopePercent: 40, cutWidthCm: 22, noiseDb: 68,
    sources: [KR_AT("kress-rtk%e2%81%bf-5-000-m%c2%b2-rasenmaehroboter-mit-oas-obstacle-avoidance-system-kr174e")], notes: [KRESS_NOTE],
  }),
  p({
    manufacturer: "Kress", model: "RTKn KR230E", navigation: RTK, uvp: 4999,
    maxAreaM2: 8000, maxSlopePercent: 40, cutWidthCm: 22, cutHeightMm: [30, 60], noiseDb: 68, multiZone: true, obstacleDetection: "camera", needsReferenceStation: false,
    sources: [KR_AT("kress-rtk%e2%81%bf-8-000-m%c2%b2-rasenmaeherroboter-mit-oas-obstacle-avoidance-system-kr230e"), src("https://www.kress.com/en-au/?p=1291374", "AU", "Modell KR230E.1")], notes: [KRESS_NOTE],
  }),
  p({
    manufacturer: "Kress", model: "RTKn KR233E", navigation: RTK, uvp: 6499,
    maxAreaM2: 12000, maxSlopePercent: 40, cutWidthCm: 35, cutHeightMm: [30, 60], noiseDb: 62, multiZone: true, obstacleDetection: "camera", needsReferenceStation: false,
    sources: [KR_SEASON, src("https://www.kress.com/en-au/?p=1293194", "AU", "Modell KR233E.1")], notes: [KRESS_NOTE],
  }),
  p({
    manufacturer: "Kress", model: "RTKn KR234E", navigation: RTK, uvp: 7499, obstacleDetection: "camera",
    maxAreaM2: 16000, maxSlopePercent: 40, cutWidthCm: 35, noiseDb: 75,
    sources: [KR_SEASON, KR_AT("kress-rtk%e2%81%bf-16-000-m%c2%b2-rasenmaeherroboter-mit-oas-obstacle-avoidance-system-kr234e")], notes: [KRESS_NOTE],
  }),
  p({
    manufacturer: "Kress", model: "RTKn KR236E", navigation: RTK, uvp: 9999,
    maxAreaM2: 24000, maxSlopePercent: 40, cutWidthCm: 35, cutHeightMm: [30, 60], noiseDb: 68, multiZone: true, obstacleDetection: "camera", needsReferenceStation: false,
    sources: [KR_AT("kress-rtk%e2%81%bf-24-000-m%c2%b2-rasenmaehroboter-mit-oas-obstacle-avoidance-system-kr236e"), src("https://www.kress.com/en-au/?p=1293428", "AU", "Modell KR236E.1")], notes: [KRESS_NOTE],
  }),
  p({
    manufacturer: "Kress", model: "RTKn KR235E", navigation: RTK, uvp: null,
    maxAreaM2: 28000, maxSlopePercent: 40, cutWidthCm: 35, cutHeightMm: [10, 60], noiseDb: 75, multiZone: true, obstacleDetection: "camera", needsReferenceStation: false,
    sources: [KR_AT("kress-rtk%e2%81%bf-28-000-m%c2%b2-rasenmaehroboter-mit-oas-obstacle-avoidance-system-kr235e"), src("https://www.kress.com/en-ie/?p=1293407", "IE")], notes: [KRESS_NOTE, "Auf kress.com/de-at derzeit ohne Preis und nicht im Saisonsortiment: Preis bei Kress anfragen"],
  }),

  // ---------------- Gardena (AT-Sortiment, Werte von gardena.com/at) ----------------
  ...([
    [600, "19921-20", 999.99, "maehroboter-smart-sileno-free-set-600-m-kabellos/970620903.html"],
    [700, "19929-94", 1199.99, "maehroboter-smart-sileno-free-700-m-kabellos/970807047.html"],
    [800, "19922-20", 1299.99, "maehroboter-smart-sileno-free-set-800-m-kabellos/970716103.html"],
    [1200, "19923-20", 1499.99, "maehroboter-smart-sileno-free-set-1200-m-kabellos/970801403.html"],
  ] as const).map(([a, art, uvp, path]) =>
    p({
      manufacturer: "Gardena", model: `smart SILENO free ${a} m²`, articleNumber: art, navigation: RTK, uvp,
      maxAreaM2: a, maxSlopePercent: 30, maxEdgeSlopePercent: 15, cutWidthCm: 22, cutHeightMm: [25, 45],
      sources: [GA_AT(path)],
    }),
  ),
  ...([
    [800, "19901-20", 679.99, "maehroboter-smart-sileno-max-800-m/970620803.html"],
    [1000, "19906-94", 924.99, "maehroboter-smart-sileno-max-1.000-m/970802347.html"],
    [1200, "19902-20", 999.99, "maehroboter-smart-sileno-max-1.200-m/970713003.html"],
    [1500, "19903-20", 1149.99, "maehroboter-smart-sileno-max-1.500-m/970713103.html"],
  ] as const).map(([a, art, uvp, path]) =>
    p({
      manufacturer: "Gardena", model: `smart SILENO max ${a} m²`, articleNumber: art, navigation: W, uvp,
      maxAreaM2: a, maxSlopePercent: 30, maxEdgeSlopePercent: 15, cutWidthCm: 22, cutHeightMm: [25, 45],
      sources: [GA_AT(path)],
    }),
  ),
  p({
    manufacturer: "Gardena", model: "smart SILENO pro 600 m²", articleNumber: "19802-20", navigation: W, uvp: 799.99,
    maxAreaM2: 600, maxSlopePercent: 25, maxEdgeSlopePercent: 15, cutWidthCm: 16, cutHeightMm: [25, 45],
    sources: [GA_AT("maehroboter-smart-sileno-pro-600-m/970713403.html")],
  }),
  p({
    manufacturer: "Gardena", model: "SILENO city 600 m²", articleNumber: "15010-20", navigation: W, uvp: 879.99,
    maxAreaM2: 600, maxSlopePercent: 35, maxEdgeSlopePercent: 10, cutWidthCm: 16, cutHeightMm: [20, 50],
    sources: [GA_AT("maehroboter-sileno-city-600-m/970450603.html")],
  }),
  p({
    manufacturer: "Gardena", model: "SILENO minimo 500 m²", articleNumber: "15202-20", navigation: W, uvp: 499.99,
    maxAreaM2: 500, maxSlopePercent: 25, maxEdgeSlopePercent: 10, cutWidthCm: 16, cutHeightMm: [20, 45],
    sources: [GA_AT("maehroboter-sileno-minimo-500-m/970462903.html")],
  }),
  p({
    manufacturer: "Gardena", model: "SILENO minimo 250 m²", articleNumber: "15201-20", navigation: W, uvp: 399.99,
    maxAreaM2: 250, maxSlopePercent: 25, maxEdgeSlopePercent: 10, cutWidthCm: 16,
    sources: [GA_AT("maehroboter-sileno-minimo-250-m/970462803.html")], 
  }),
  // ---------------- Ergänzt am 03.12.2026 (AT-Herstellerseiten, UVP = regulärer Preis inkl. MwSt.) ----------------
  // Husqvarna Profi-Modelle (EPOS, kabellos mit Referenzstation)
  p({
    manufacturer: "Husqvarna", model: "Automower 520 EPOS", articleNumber: "970 80 08-12", navigation: RTK, uvp: 4199,
    maxAreaM2: 5000, maxSlopePercent: 45, maxEdgeSlopePercent: 15, cutWidthCm: 24, cutHeightMm: [20, 60], noiseDb: 62, needsReferenceStation: true,
    sources: [HQ_AT("automower-520epos")], notes: ["Profi-Modell", "EPOS-Referenzstation nötig"],
  }),
  p({
    manufacturer: "Husqvarna", model: "Automower 535 AWD EPOS", articleNumber: "970 74 55-12", navigation: ["rtk", "wire"], uvp: 5999,
    maxAreaM2: 6000, maxSlopePercent: 70, maxEdgeSlopePercent: 50, needsReferenceStation: true,
    sources: [HQ_AT("automower-535awd-epos")], notes: ["Profi-Modell mit Allradantrieb", "Begrenzung laut Hersteller: Kabel oder virtuell"],
  }),
  p({
    manufacturer: "Husqvarna", model: "Automower 540 EPOS", articleNumber: "970 73 03-12", navigation: RTK, uvp: 5799,
    maxAreaM2: 8000, maxSlopePercent: 50, maxEdgeSlopePercent: 20, needsReferenceStation: true,
    sources: [HQ_AT("automower-540epos")], notes: ["Profi-Modell", "Steigungswerte bei ROTH gegenprüfen"],
  }),
  p({
    manufacturer: "Husqvarna", model: "Automower 560 EPOS", articleNumber: "970 73 04-12", navigation: RTK, uvp: 7499,
    maxAreaM2: 12000, maxSlopePercent: 50, maxEdgeSlopePercent: 20, needsReferenceStation: true,
    sources: [HQ_AT("automower-560epos")], notes: ["Profi-Modell", "Steigungswerte bei ROTH gegenprüfen"],
  }),
  p({
    manufacturer: "Husqvarna", model: "Automower 580 EPOS", articleNumber: "970 80 38-12", navigation: RTK, uvp: 9249,
    maxAreaM2: 16000, maxSlopePercent: 45, maxEdgeSlopePercent: 20, needsReferenceStation: true,
    sources: [HQ_AT("automower-580epos")], notes: ["Profi-Modell", "Steigungswerte bei ROTH gegenprüfen"],
  }),
  p({
    manufacturer: "Husqvarna", model: "Automower 580L EPOS", navigation: RTK, uvp: 9249,
    maxAreaM2: 16000, maxSlopePercent: 45, maxEdgeSlopePercent: 20, cutWidthCm: 26, cutHeightMm: [10, 50], needsReferenceStation: true,
    sources: [HQ_AT("automower-580l-epos")], notes: ["Profi-Modell für kurzen Schnitt (Sportrasen)"],
  }),

  // Kress Mission (mit Begrenzungskabel)
  ...(
    [
      ["Mission Nano KR101E", 599, 600, 35, 18, null],
      ["Mission KR120E", 699, 1000, 35, 22, null],
      ["Mission KR121E", 799, 1000, 35, 22, "camera"],
      ["Mission KR122E", 1099, 1500, 35, 22, "camera"],
      ["Mission KR123E", 1399, 2000, 35, 22, "camera"],
      ["Mission Mega KR133E", 1999, 3000, 45, 35, "camera"],
      ["Mission Mega KR136E", 2499, 5000, 45, 35, "camera"],
    ] as const
  ).map(([model, uvp, area, slope, cut, od]) =>
    p({
      manufacturer: "Kress", model, navigation: W, uvp,
      maxAreaM2: area, maxSlopePercent: slope, cutWidthCm: cut, obstacleDetection: od,
      sources: [{ ...krPage(model), note: "UVP (regulärer Preis) und technische Daten" }],
      notes: [KRESS_NOTE, "OAS = Hinderniserkennung per Kamera"],
    }),
  ),

  // Kress EyePilot (Satellit + Kamera, kein Kabel)
  ...(
    [
      ["EyePilot KR250E", 999, 500, 20],
      ["EyePilot KR260E mit ZeroTrim", 1299, 700, 20],
      ["EyePilot KR251E", 1499, 1000, 20],
      ["EyePilot KR261E mit ZeroTrim", 2199, 1000, 20],
      ["EyePilot KR271E mit ZeroTrim und 4G", 2499, 1500, 22],
      ["EyePilot KR273E mit ZeroTrim und 4G", 3299, 3000, 22],
      ["EyePilot KR274E mit ZeroTrim", 3999, 5000, 24],
    ] as const
  ).map(([model, uvp, area, cut]) =>
    p({
      manufacturer: "Kress", model, navigation: ["rtk", "vision"], uvp,
      maxAreaM2: area, maxSlopePercent: 40, cutWidthCm: cut, obstacleDetection: "camera",
      sources: [{ ...krPage(model), note: "UVP (regulärer Preis) und technische Daten" }],
      notes: ["Fläche laut Modellbezeichnung des Herstellers"],
    }),
  ),

  // Segway Navimow laut Online-Shop des Herstellers für DE/AT (de.navimow.com, Länderwahl „Österreich (EUR)“), abgerufen 03.12.2026.
  // Der Shop nennt Preispaare ohne Kennzeichnung; als UVP gilt der höhere (reguläre) Wert. Achtung: Abruf im Black-Friday-Zeitraum, UVP bei Segway/ROTH bestätigen.
  ...(
    [
      ["i205 AWD", 999, 500, 45, ["rtk", "vision"], "navimow-i2-awd-robot-lawn-mower", "Netz-RTK + Kamera, Allrad"],
      ["i206 AWD", 949, 600, 45, ["rtk", "vision"], "navimow-i2-awd-robot-lawn-mower", "Netz-RTK + Kamera, Allrad"],
      ["i208 AWD", 1099, 800, 45, ["rtk", "vision"], "navimow-i2-awd-robot-lawn-mower", "Netz-RTK + Kamera, Allrad"],
      ["i208 LiDAR", 1199, 800, 45, ["vision"], "navimow-i2-lidar-robot-lawn-mower", "LiDAR + Kamera (als „Kamera“ geführt)"],
      ["i210 LiDAR", 1249, 1000, 45, ["vision"], "navimow-i2-lidar-robot-lawn-mower", "LiDAR + Kamera (als „Kamera“ geführt)"],
      ["i215 LiDAR", 1399, 1500, 45, ["vision"], "navimow-i2-lidar-robot-lawn-mower", "LiDAR + Kamera (als „Kamera“ geführt)"],
      ["i220 LiDAR", 1599, 2000, 45, ["vision"], "navimow-i2-lidar-robot-lawn-mower", "LiDAR + Kamera (als „Kamera“ geführt)"],
      ["i210 LiDAR Pro", 1599, 1000, 55, ["rtk", "vision"], "navimow-i2-lidar-pro-robot-lawn-mower", "LiDAR + Netz-RTK + Kamera, Allrad"],
      ["i220 LiDAR Pro", 1999, 2000, 55, ["rtk", "vision"], "navimow-i2-lidar-pro-robot-lawn-mower", "LiDAR + Netz-RTK + Kamera, Allrad"],
      ["X430", 2799, 3000, 84, ["rtk", "vision"], "navimow-x4-robot-lawn-mower", "Netz-RTK + 360°-Kamera, Allrad"],
      ["X450", 3199, 5000, 84, ["rtk", "vision"], "navimow-x4-robot-lawn-mower", "Netz-RTK + 360°-Kamera, Allrad"],
      ["i105E", 799, 500, 30, ["vision"], "navimow-i-robot-lawn-mower", "Kamera; Steigung laut Hersteller „30 % beim Klettern“"],
      ["i108E", 1299, 800, 30, ["vision"], "navimow-i-robot-lawn-mower", "Kamera; Steigung laut Hersteller „30 % beim Klettern“"],
    ] as const
  ).map(([model, uvp, area, slope, nav, page, note]) =>
    p({
      manufacturer: "Segway Navimow", model, navigation: [...nav], uvp,
      maxAreaM2: area, maxSlopePercent: slope, obstacleDetection: "camera", needsReferenceStation: false,
      sources: [
        src("https://de.navimow.com/", "AT", "UVP: höherer Preis im Hersteller-Shop (Länderwahl Österreich), nicht als UVP gekennzeichnet"),
        src(`https://de.navimow.com/pages/${page}`, "DE", "Fläche laut Modellbezeichnung, Steigung und Navigation"),
      ],
      notes: [note, "UVP bei Segway bzw. im Einkauf bestätigen (Abruf im Black-Friday-Zeitraum)"],
    }),
  ),

  // Gardena
  p({
    manufacturer: "Gardena", model: "smart SILENO sense 400 m²", articleNumber: "19941-20", navigation: ["vision"], uvp: 999.99,
    maxAreaM2: 400, maxSlopePercent: 25, maxEdgeSlopePercent: 25, cutWidthCm: 16, cutHeightMm: [25, 45], noiseDb: 57, obstacleDetection: "camera",
    sources: [GA_AT("maehroboter-smart-sileno-sense-400-m/970818003.html")], notes: ["Kabellos, kameragestützt"],
  }),
  p({
    manufacturer: "Gardena", model: "smart SILENO sense 600 m²", articleNumber: "19942-20", navigation: ["vision"], uvp: 1099.99,
    maxAreaM2: 600, maxSlopePercent: 25, maxEdgeSlopePercent: 25, cutWidthCm: 16, cutHeightMm: [25, 45], noiseDb: 57, obstacleDetection: "camera",
    sources: [GA_AT("maehroboter-smart-sileno-sense-600-m/970817803.html")], notes: ["Kabellos, kameragestützt"],
  }),
  p({
    manufacturer: "Gardena", model: "smart SILENO pro 500 m²", articleNumber: "19803-94", navigation: W, uvp: 699.99,
    maxAreaM2: 500, maxSlopePercent: 25, maxEdgeSlopePercent: 15, cutWidthCm: 16, noiseDb: 57,
    sources: [GA_AT("maehroboter-smart-sileno-pro-500-m/970814947.html")], notes: ["Am 03.12.2026 beim Hersteller als nicht lagernd angezeigt"],
  }),
];

/**
 * Flächenleistung für die theoretische Mähzeit (abgerufen 02.12.2026, AT-Herstellerseiten).
 * Kein Hersteller nennt sie einheitlich, daher aus den Herstellerangaben abgeleitet:
 *  - Husqvarna: „Maximale Flächenkapazität“ ÷ „Maximale aktive Zeit“ pro Tag (inkl. Laden)
 *  - Kress: „Flächenleistung in 48h“ bzw. „Empfohlene Fläche (Schnitt alle 48h)“ ÷ 48 h
 * Segway Navimow und Gardena geben keine Grundlage an → leer, im Admin eintragbar.
 */
const HQ = (area: number, h: number) => ({ areaPerHourM2: Math.round(area / h), areaPerHourBasis: `Husqvarna: ${area.toLocaleString("de-AT")} m² bei max. ${h} h aktiver Zeit pro Tag` });
const KR = (area: number) => ({ areaPerHourM2: Math.round(area / 48), areaPerHourBasis: `Kress: ${area.toLocaleString("de-AT")} m² in 48 h` });
const GA = (area: number, h: number) => ({ areaPerHourM2: Math.round(area / h), areaPerHourBasis: `Gardena: ${area.toLocaleString("de-AT")} m² bei ${h} h Betriebszeit pro Tag` });
const AREA_RATE: Record<string, { areaPerHourM2: number; areaPerHourBasis: string }> = {
  "gardena-smart-sileno-sense-400-m": GA(400, 16),
  "gardena-smart-sileno-sense-600-m": GA(600, 16),
  "gardena-smart-sileno-pro-500-m": GA(500, 15),
  "kress-mission-nano-kr101e": KR(600),
  "kress-mission-kr120e": KR(1000),
  "kress-mission-kr121e": KR(1000),
  "kress-mission-kr122e": KR(1500),
  "kress-mission-kr123e": KR(2000),
  "kress-mission-mega-kr133e": KR(3000),
  "kress-mission-mega-kr136e": KR(5000),
  "husqvarna-automower-430v-nera": HQ(4800, 24),
  "husqvarna-automower-450v-nera": HQ(7500, 24),
  "husqvarna-automower-320-nera": HQ(3300, 24),
  "husqvarna-automower-435x-awd-nera-mit-epos": HQ(5000, 24),
  "husqvarna-automower-310e-nera": HQ(1500, 24),
  "husqvarna-automower-305e-nera": HQ(900, 15),
  "husqvarna-automower-315-mark-ii": HQ(1500, 24),
  "husqvarna-automower-305": HQ(600, 10),
  "husqvarna-automower-aspire-r6v": HQ(600, 13),
  "husqvarna-automower-aspire-r4": HQ(400, 9),
  "kress-rtkn-kr172e": KR(2000),
  "kress-rtkn-kr174e": KR(5000),
  "kress-rtkn-kr230e": KR(8000),
  "kress-rtkn-kr236e": KR(24000),
  "kress-rtkn-kr160e": KR(600),
  "kress-rtkn-kr171e": KR(1500),
  "kress-rtkn-kr233e": KR(12000),
  "kress-rtkn-kr234e": KR(16000),
  "kress-eyepilot-kr271e-mit-zerotrim-und-4g": { areaPerHourM2: Math.round(1500 / 24), areaPerHourBasis: "Kress: 1.500 m² in 24 h" },
  "kress-eyepilot-kr273e-mit-zerotrim-und-4g": { areaPerHourM2: Math.round(3000 / 24), areaPerHourBasis: "Kress: 3.000 m² in 24 h" },
  "kress-eyepilot-kr274e-mit-zerotrim": { areaPerHourM2: Math.round(10000 / 48), areaPerHourBasis: "Kress: 10.000 m² in 48 h" },
  "gardena-smart-sileno-free-600-m": GA(600, 9),
  "gardena-smart-sileno-free-700-m": GA(700, 10),
  "gardena-smart-sileno-free-800-m": GA(800, 11),
  "gardena-smart-sileno-free-1200-m": GA(1200, 17),
  "gardena-smart-sileno-max-800-m": GA(800, 14),
  "gardena-smart-sileno-max-1000-m": GA(1000, 19),
  "gardena-smart-sileno-max-1200-m": GA(1200, 17),
  "gardena-smart-sileno-max-1500-m": GA(1500, 22),
  "gardena-smart-sileno-pro-600-m": GA(600, 18),
  "gardena-sileno-city-600-m": GA(600, 13),
  "gardena-sileno-minimo-500-m": GA(500, 12),
  "gardena-sileno-minimo-250-m": GA(250, 5.5),
};

export const PRODUCT_CATALOG: Product[] = CATALOG_BASE.map((p) => {
  const r = AREA_RATE[p.id];
  return { ...p, areaPerHourM2: r?.areaPerHourM2 ?? null, areaPerHourBasis: r?.areaPerHourBasis ?? null };
});
