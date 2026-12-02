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
    notes: ["In AT als Kabelversion; kabelfrei mit EPOS-Plug-in und Referenzstation (Zubehör)", "Bei unregelmäßigem Mähmuster 2.200 m²"],
  }),
  p({
    manufacturer: "Husqvarna", model: "Automower 435X AWD NERA mit EPOS", articleNumber: "970 74 52-00", navigation: ["rtk", "wire"],
    maxAreaM2: 3500, maxSlopePercent: 70, maxEdgeSlopePercent: 50, cutWidthCm: 22, cutHeightMm: [30, 70], noiseDb: 60, multiZone: true, obstacleDetection: "ultrasonic", needsReferenceStation: true,
    sources: [HQ_AT("automower-435x-awd-nera-mit-kabelloser-epos-technologie"), src("https://husqvarna.com/ie/robotic-lawn-mowers/automower-435x-awd-nera-with-wire-free-technology", "IE")],
    notes: ["Allradantrieb", "Mit systematischem Mähen laut Hersteller 5.000 m²", "UVP AT noch nicht erfasst"],
  }),
  p({
    manufacturer: "Husqvarna", model: "Automower 310E NERA", articleNumber: "970 65 41-55", navigation: RTK,
    maxAreaM2: 1000, maxSlopePercent: 30, maxEdgeSlopePercent: 20, cutWidthCm: 22, cutHeightMm: [20, 55], noiseDb: 60, multiZone: true, obstacleDetection: "none", needsReferenceStation: true,
    sources: [HQ_AT("automower-310e-nera"), src("https://www.husqvarna.com/uk/robotic-lawn-mowers/automower-310e-nera-with-husqvarna-epos/", "UK")],
    notes: ["EPOS-Plug-in und Referenzstation im Lieferumfang", "Vergleichsübersicht nennt 1.500 m²", "UVP AT noch nicht erfasst"],
  }),
  p({
    manufacturer: "Husqvarna", model: "Automower 305E NERA", navigation: ["rtk", "wire"],
    maxAreaM2: 900, maxSlopePercent: 30, maxEdgeSlopePercent: 20, cutWidthCm: 22, cutHeightMm: [20, 55], obstacleDetection: "none",
    sources: [HQ_AT("automower-305e-nera"), HQ_GUIDE], notes: ["UVP AT noch nicht erfasst"],
  }),
  p({
    manufacturer: "Husqvarna", model: "Automower 312V", articleNumber: "970 83 11-12", navigation: ["vision"], uvp: 1799,
    maxAreaM2: 1200, maxSlopePercent: 40, cutWidthCm: 22, cutHeightMm: [20, 50], obstacleDetection: "camera",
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
    manufacturer: "Husqvarna", model: "Automower Aspire R6V", navigation: ["vision"],
    maxAreaM2: 600, maxSlopePercent: 40, maxEdgeSlopePercent: 15, cutWidthCm: 22, cutHeightMm: [20, 50], obstacleDetection: "camera",
    sources: [HQ_AT("automower-aspire-r6v"), HQ_GUIDE], notes: ["UVP AT noch nicht erfasst"],
  }),
  p({
    manufacturer: "Husqvarna", model: "Automower Aspire R4", navigation: W, uvp: 899,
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
    maxAreaM2: 600, maxSlopePercent: 40,
    sources: [KR_AT("kress-rtk%e2%81%bf-600-m%c2%b2-maehroboter-kr160e")], notes: [KRESS_NOTE, "Technische Daten noch nicht erfasst"],
  }),
  p({
    manufacturer: "Kress", model: "RTKn KR171E", navigation: RTK, uvp: 1699, obstacleDetection: "camera",
    maxAreaM2: 1500, maxSlopePercent: 40,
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
    maxAreaM2: 5000, maxSlopePercent: 40,
    sources: [KR_AT("kress-rtk%e2%81%bf-5-000-m%c2%b2-rasenmaehroboter-mit-oas-obstacle-avoidance-system-kr174e")], notes: [KRESS_NOTE, "Technische Daten noch nicht erfasst"],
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
    maxAreaM2: 16000, maxSlopePercent: 40,
    sources: [KR_SEASON, KR_AT("kress-rtk%e2%81%bf-16-000-m%c2%b2-rasenmaeherroboter-mit-oas-obstacle-avoidance-system-kr234e")], notes: [KRESS_NOTE],
  }),
  p({
    manufacturer: "Kress", model: "RTKn KR236E", navigation: RTK, uvp: 9999,
    maxAreaM2: 24000, maxSlopePercent: 40, cutWidthCm: 35, cutHeightMm: [30, 60], noiseDb: 68, multiZone: true, obstacleDetection: "camera", needsReferenceStation: false,
    sources: [KR_AT("kress-rtk%e2%81%bf-24-000-m%c2%b2-rasenmaehroboter-mit-oas-obstacle-avoidance-system-kr236e"), src("https://www.kress.com/en-au/?p=1293428", "AU", "Modell KR236E.1")], notes: [KRESS_NOTE],
  }),
  p({
    manufacturer: "Kress", model: "RTKn KR235E", navigation: RTK, uvp: 12999,
    maxAreaM2: 28000, maxSlopePercent: 40, cutWidthCm: 35, cutHeightMm: [10, 60], noiseDb: 75, multiZone: true, obstacleDetection: "camera", needsReferenceStation: false,
    sources: [KR_AT("kress-rtk%e2%81%bf-28-000-m%c2%b2-rasenmaehroboter-mit-oas-obstacle-avoidance-system-kr235e"), src("https://www.kress.com/en-ie/?p=1293407", "IE")], notes: [KRESS_NOTE],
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
    [1500, null, 1149.99, "maehroboter-smart-sileno-max-1.500-m/970713103.html"],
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
    manufacturer: "Gardena", model: "SILENO minimo 250 m²", navigation: W,
    maxAreaM2: 250, maxSlopePercent: 25,
    sources: [GA_AT("maehroboter-sileno-minimo-250-m/970462803.html")], notes: ["Steigung laut Gardena-Seitenbeschreibung", "UVP AT noch nicht erfasst"],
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
const AREA_RATE: Record<string, { areaPerHourM2: number; areaPerHourBasis: string }> = {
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
};

export const PRODUCT_CATALOG: Product[] = CATALOG_BASE.map((p) => {
  const r = AREA_RATE[p.id];
  return { ...p, areaPerHourM2: r?.areaPerHourM2 ?? null, areaPerHourBasis: r?.areaPerHourBasis ?? null };
});
