import type { Navigation, Product, ProductSource } from "./types";

/**
 * Start-Produktdaten. Technische Werte von den offiziellen Herstellerseiten, abgerufen am 02.12.2026.
 * Alle Einträge haben Status „unverified“, bis ROTH sie im Admin-Bereich prüft.
 * Preise und Installationskosten sind bewusst leer: sie kommen von ROTH (Admin), nicht von ausländischen Herstellershops.
 * Es werden nur Zahlenwerte übernommen, keine Texte, Bilder oder Logos der Hersteller.
 */
const D = "2026-12-02";
const src = (url: string, market: string, note?: string): ProductSource => ({ url, retrievedAt: D, market, note });

const HQ_GUIDE = src("https://www.husqvarna.com/uk/learn-and-discover/comparison-guide/", "UK", "Vergleichsübersicht");
const KRESS_NOTE = "Fläche = empfohlene Fläche bei Mähen alle 48 h; Herstellerangabe zur Maximalfläche (alle 72 h) liegt höher";
const NAVIMOW_NOTE = "Werte aus der Spezifikationstabelle der UK-Seite; im Browser gegenprüfen";

type Spec = Omit<Product, "id" | "status" | "active" | "salesPriority" | "salesMode" | "priceCents" | "installationCents" | "articleNumber" | "notes" | "obstacleDetection" | "needsReferenceStation" | "multiZone" | "noiseDb" | "maxEdgeSlopePercent"> &
  Partial<Pick<Product, "articleNumber" | "notes" | "obstacleDetection" | "needsReferenceStation" | "multiZone" | "noiseDb" | "maxEdgeSlopePercent">>;

function p(s: Spec): Product {
  const id = `${s.manufacturer}-${s.model}`.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return {
    articleNumber: null,
    maxEdgeSlopePercent: null,
    noiseDb: null,
    multiZone: null,
    obstacleDetection: null,
    needsReferenceStation: null,
    ...s,
    id,
    status: "unverified",
    active: true,
    salesPriority: 0,
    salesMode: "normal",
    priceCents: null,
    installationCents: null,
  };
}

const W: Navigation[] = ["wire"];
const RTK: Navigation[] = ["rtk"];

export const PRODUCT_CATALOG: Product[] = [
  // ---------------- Husqvarna ----------------
  p({
    manufacturer: "Husqvarna", model: "Automower 405XE NERA", articleNumber: "970 65 43-03", navigation: W,
    maxAreaM2: 600, maxSlopePercent: 30, maxEdgeSlopePercent: 20, cutWidthCm: 22, cutHeightMm: [20, 55], noiseDb: 60, multiZone: true, obstacleDetection: "radar",
    sources: [src("https://www.husqvarna.com/ie/robotic-lawn-mowers/automower-405xe-nera/", "IE")],
    notes: ["Kabelfrei nur mit EPOS-Plug-in (Zubehör)"],
  }),
  p({
    manufacturer: "Husqvarna", model: "Automower 410XE NERA", articleNumber: "970 65 44-03", navigation: W,
    maxAreaM2: 1000, maxSlopePercent: 30, maxEdgeSlopePercent: 20, cutWidthCm: 22, cutHeightMm: [20, 55], noiseDb: 60, multiZone: true,
    sources: [src("https://www.husqvarna.com/uk/robotic-lawn-mowers/automower-410xe-nera/", "UK")],
    notes: ["Kabelfrei nur mit EPOS-Plug-in (Zubehör)", "Vergleichsübersicht nennt 1.500 m² für 410VE – andere Variante"],
  }),
  p({
    manufacturer: "Husqvarna", model: "Automower 310E NERA mit EPOS", articleNumber: "970 65 41-55", navigation: RTK,
    maxAreaM2: 1000, maxSlopePercent: 30, maxEdgeSlopePercent: 20, cutWidthCm: 22, cutHeightMm: [20, 55], noiseDb: 60, multiZone: true, obstacleDetection: "none", needsReferenceStation: true,
    sources: [src("https://www.husqvarna.com/uk/robotic-lawn-mowers/automower-310e-nera-with-husqvarna-epos/", "UK")],
    notes: ["EPOS-Plug-in und Referenzstation im Lieferumfang", "Vergleichsübersicht nennt 1.500 m²"],
  }),
  p({
    manufacturer: "Husqvarna", model: "Automower 320 NERA mit EPOS", articleNumber: "970 53 51-57", navigation: ["rtk", "wire"],
    maxAreaM2: 3300, maxSlopePercent: 50, maxEdgeSlopePercent: 25, cutWidthCm: 24, cutHeightMm: [20, 60], noiseDb: 58, multiZone: true, obstacleDetection: "none", needsReferenceStation: true,
    sources: [src("https://husqvarna.com/uk/robotic-lawn-mowers/automower-320nera-with-husqvarna-epos", "UK")],
    notes: ["Bei unregelmäßigem Mähmuster 2.200 m²"],
  }),
  p({
    manufacturer: "Husqvarna", model: "Automower 430V NERA", articleNumber: "970 82 01-03", navigation: ["vision", "rtk"],
    maxAreaM2: 4800, maxSlopePercent: 50, maxEdgeSlopePercent: 25, cutWidthCm: 24, cutHeightMm: [20, 60], noiseDb: 56, multiZone: true, obstacleDetection: "camera", needsReferenceStation: false,
    sources: [src("https://www.husqvarna.com/uk/robotic-lawn-mowers/automower-430v-nera/", "UK"), HQ_GUIDE],
    notes: ["EPOS-Referenzstation optional", "Bei unregelmäßigem Mähmuster 3.200 m²"],
  }),
  p({
    manufacturer: "Husqvarna", model: "Automower 450V NERA", navigation: ["vision", "rtk"],
    maxAreaM2: 7500, maxSlopePercent: 50, cutWidthCm: 24, cutHeightMm: [20, 60], obstacleDetection: "camera",
    sources: [HQ_GUIDE],
  }),
  p({
    manufacturer: "Husqvarna", model: "Automower 435X AWD NERA", articleNumber: "970 74 52-00", navigation: ["rtk", "wire"],
    maxAreaM2: 3500, maxSlopePercent: 70, maxEdgeSlopePercent: 50, cutWidthCm: 22, cutHeightMm: [30, 70], noiseDb: 60, multiZone: true, obstacleDetection: "ultrasonic", needsReferenceStation: true,
    sources: [src("https://husqvarna.com/ie/robotic-lawn-mowers/automower-435x-awd-nera-with-wire-free-technology", "IE")],
    notes: ["Allradantrieb", "Mit systematischem Mähen laut Hersteller 5.000 m²"],
  }),
  p({
    manufacturer: "Husqvarna", model: "Automower 410VE NERA", navigation: ["vision"],
    maxAreaM2: 1500, maxSlopePercent: 30, cutWidthCm: 22, cutHeightMm: [20, 55], obstacleDetection: "camera",
    sources: [HQ_GUIDE],
  }),
  p({
    manufacturer: "Husqvarna", model: "Automower 405VE NERA", navigation: ["vision"],
    maxAreaM2: 900, maxSlopePercent: 30, cutWidthCm: 22, cutHeightMm: [20, 55], obstacleDetection: "camera",
    sources: [HQ_GUIDE],
  }),
  p({
    manufacturer: "Husqvarna", model: "Automower 312V", navigation: ["vision"],
    maxAreaM2: 1200, maxSlopePercent: 40, cutWidthCm: 22, cutHeightMm: [20, 50], obstacleDetection: "camera",
    sources: [HQ_GUIDE],
  }),
  p({
    manufacturer: "Husqvarna", model: "Automower 308V", navigation: ["vision"],
    maxAreaM2: 800, maxSlopePercent: 40, cutWidthCm: 22, cutHeightMm: [20, 50], obstacleDetection: "camera",
    sources: [HQ_GUIDE],
  }),
  p({
    manufacturer: "Husqvarna", model: "Automower 305E NERA", navigation: ["rtk", "wire"],
    maxAreaM2: 900, maxSlopePercent: 30, cutWidthCm: 22, cutHeightMm: [20, 55], obstacleDetection: "none",
    sources: [HQ_GUIDE],
  }),
  p({
    manufacturer: "Husqvarna", model: "Automower 315 Mark II", navigation: W,
    maxAreaM2: 1500, maxSlopePercent: 40, cutWidthCm: 22, cutHeightMm: [20, 50], obstacleDetection: "none",
    sources: [HQ_GUIDE],
  }),
  p({
    manufacturer: "Husqvarna", model: "Automower 305", navigation: W,
    maxAreaM2: 600, maxSlopePercent: 40, cutWidthCm: 22, cutHeightMm: [20, 50], obstacleDetection: "none",
    sources: [HQ_GUIDE],
  }),
  p({
    manufacturer: "Husqvarna", model: "Automower Aspire R6V", navigation: ["vision"],
    maxAreaM2: 600, maxSlopePercent: 40, cutWidthCm: 22, cutHeightMm: [20, 50], obstacleDetection: "camera",
    sources: [HQ_GUIDE],
  }),
  p({
    manufacturer: "Husqvarna", model: "Automower Aspire R4", navigation: W,
    maxAreaM2: 400, maxSlopePercent: 25, cutWidthCm: 16, cutHeightMm: [20, 45], obstacleDetection: "none",
    sources: [HQ_GUIDE],
  }),

  // ---------------- Segway Navimow ----------------
  ...([
    ["X315", 1500, "segway-navimow-x315"],
    ["X330", 3000, "segway-navimow-x330"],
    ["X350", 5000, "segway-navimow-x350"],
    ["X390", 10000, "segway-navimow-x390"],
  ] as const).map(([m, area, slug]) =>
    p({
      manufacturer: "Segway Navimow", model: `Navimow ${m}`, navigation: ["rtk", "vision"],
      maxAreaM2: area, maxSlopePercent: 50, maxEdgeSlopePercent: 25, cutWidthCm: 23.7, cutHeightMm: [20, 70], noiseDb: 60,
      sources: [src(`https://uk.navimow.com/products/${slug}`, "UK", NAVIMOW_NOTE), src("https://navimow.segway.com/pages/navimow-x3-specs", "INT")],
      notes: ["Positionierung EFLS 3.0; ob eine eigene Antenne nötig ist, ist in den Quellen widersprüchlich (Netz-RTK vs. separate Antenne)"],
    }),
  ),

  // ---------------- Kress ----------------
  p({
    manufacturer: "Kress", model: "RTKn KR172E", navigation: RTK,
    maxAreaM2: 2000, maxSlopePercent: 40, cutWidthCm: 20, cutHeightMm: [30, 60], noiseDb: 59, multiZone: true, obstacleDetection: "none", needsReferenceStation: false,
    sources: [src("https://www.kress.com/en-ie/?p=1291951", "IE")], notes: [KRESS_NOTE, "Variante KR172E.A mit Hinderniserkennung erhältlich"],
  }),
  p({
    manufacturer: "Kress", model: "RTKn KR230E", navigation: RTK,
    maxAreaM2: 8000, maxSlopePercent: 40, cutWidthCm: 22, cutHeightMm: [30, 60], noiseDb: 68, multiZone: true, obstacleDetection: "camera", needsReferenceStation: false,
    sources: [src("https://www.kress.com/en-au/?p=1291374", "AU", "Modell KR230E.1")], notes: [KRESS_NOTE],
  }),
  p({
    manufacturer: "Kress", model: "RTKn KR233E", navigation: RTK,
    maxAreaM2: 12000, maxSlopePercent: 40, cutWidthCm: 35, cutHeightMm: [30, 60], noiseDb: 62, multiZone: true, obstacleDetection: "camera", needsReferenceStation: false,
    sources: [src("https://www.kress.com/en-au/?p=1293194", "AU", "Modell KR233E.1")], notes: [KRESS_NOTE],
  }),
  p({
    manufacturer: "Kress", model: "RTKn KR236E", navigation: RTK,
    maxAreaM2: 24000, maxSlopePercent: 40, cutWidthCm: 35, cutHeightMm: [30, 60], noiseDb: 68, multiZone: true, obstacleDetection: "camera", needsReferenceStation: false,
    sources: [src("https://www.kress.com/en-au/?p=1293428", "AU", "Modell KR236E.1")], notes: [KRESS_NOTE],
  }),
  p({
    manufacturer: "Kress", model: "RTKn KR235E", navigation: RTK,
    maxAreaM2: 28000, maxSlopePercent: 40, cutWidthCm: 35, cutHeightMm: [10, 60], noiseDb: 75, multiZone: true, obstacleDetection: "camera", needsReferenceStation: false,
    sources: [src("https://www.kress.com/en-ie/?p=1293407", "IE")], notes: [KRESS_NOTE],
  }),

  // ---------------- Gardena ----------------
  ...([600, 800, 1200] as const).map((a) =>
    p({
      manufacturer: "Gardena", model: `smart SILENO free ${a} m²`, articleNumber: a === 600 ? "19921-20" : null, navigation: RTK,
      maxAreaM2: a, maxSlopePercent: 30, noiseDb: 58, cutWidthCm: null, cutHeightMm: null,
      sources: [src("https://gardena.com/int/c/discover/products/lawn-care/robotic-lawnmowers", "INT")],
    }),
  ),
  ...([800, 1200, 1500] as const).map((a) =>
    p({
      manufacturer: "Gardena", model: `smart SILENO max ${a} m²`, navigation: W,
      maxAreaM2: a, maxSlopePercent: 25, cutWidthCm: null, cutHeightMm: null,
      sources: [src("https://www.gardena.com/int/c/discover/products/lawn-care/wired-robot-lawnmower", "INT")],
      notes: ["Hersteller nennt 25–30 % gemeinsam für SILENO max und pro; hier vorsichtig 25 %"],
    }),
  ),
  p({
    manufacturer: "Gardena", model: "smart SILENO pro 600 m²", navigation: W,
    maxAreaM2: 600, maxSlopePercent: 25, cutWidthCm: null, cutHeightMm: null,
    sources: [src("https://www.gardena.com/int/c/discover/products/lawn-care/wired-robot-lawnmower", "INT")],
    notes: ["Hersteller nennt 25–30 % gemeinsam für SILENO max und pro; hier vorsichtig 25 %"],
  }),
  ...([250, 500] as const).map((a) =>
    p({
      manufacturer: "Gardena", model: `SILENO minimo ${a} m²`, navigation: W,
      maxAreaM2: a, maxSlopePercent: null, cutWidthCm: null, cutHeightMm: null,
      sources: [src("https://www.gardena.com/int/c/discover/products/lawn-care/wired-robot-lawnmower", "INT")],
    }),
  ),
];
