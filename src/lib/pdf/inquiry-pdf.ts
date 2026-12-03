import { SOURCES_SHORT } from "@/lib/config/legal";
const LEGAL_BASE = "roboter.roth-wt.com";
/**
 * PDF der Anfrage – wird im Browser erzeugt (jsPDF, MIT-Lizenz) und nur per Mail an ROTH geschickt bzw. vom Kunden gespeichert.
 * Kein Speichern auf dem Server.
 */
import { SLOPE_CLASSES } from "@/lib/terrain/slope";

export interface InquiryPdfData {
  number: string;
  createdAt: Date;
  customer: { name: string; email: string; phone?: string; message?: string };
  address: string;
  parcels: string[];
  areas: { netM2: number; parcelM2: number | null; perimeterM: number; wireM: number; zones: { name: string; netM2: number }[] };
  obstacles: { label: string; count: number; areaM2: number }[];
  slope: { meanPercent: number; p95Percent: number; maxPercent: number; edgeP95Percent: number | null; quality: string; dataDate?: string } | null;
  /** Einschätzung des Kunden, wenn er die erkannte Steigung korrigiert hat */
  slopeCustomer?: { title: string; percent: number } | null;
  recommendation: {
    risk: "green" | "yellow" | "red";
    riskText: string;
    chosen: { name: string; isPrimary: boolean; specs: [string, string][]; pros: string[]; warnings: string[] } | null;
    alternatives: string[];
  };
  wishes: string[];
  estimate: { label: string; value: string }[];
  images: { plan: string | null; slope: string | null; logo: string | null; product?: string | null; brand?: string | null };
  productCredit?: string;
  priceCents?: number | null;
  company: { brand: string; legalName: string; street: string; city: string; email: string; website: string };
}

const RISK_COLOR: Record<string, [number, number, number]> = { green: [67, 160, 71], yellow: [251, 192, 45], red: [229, 57, 53] };
const RISK_TEXT: Record<string, string> = { green: "Grün", yellow: "Gelb", red: "Rot" };
const BRAND: [number, number, number] = [0, 127, 131];
const ACCENT: [number, number, number] = [239, 126, 26];

/** Zeichen, die die Standardschrift (WinAnsi) nicht kennt, ersetzen */
function clean(s: string): string {
  return s
    .replace(/[✓✔]/g, "+")
    .replace(/[⚠]/g, "!")
    .replace(/[≈]/g, "ca.")
    .replace(/[→]/g, "->")
    .replace(/[ⁿ]/g, "n")
    .replace(/[‑]/g, "-")
    .replace(/[^\x20-\x7E\xA0-\xFF–—‘’“”„€…\n]/g, "");
}

const fmt0 = (v: number) => new Intl.NumberFormat("de-AT", { maximumFractionDigits: 0 }).format(v);
const fmt1 = (v: number) => new Intl.NumberFormat("de-AT", { maximumFractionDigits: 1 }).format(v);

export async function buildInquiryPdf(d: InquiryPdfData): Promise<Blob> {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "mm", format: "a4", compress: true });
  const W = 210, M = 15, CW = W - 2 * M, BOTTOM = 278;
  let y = 0;

  const fmtImg = (url: string) => (url.startsWith("data:image/png") ? "PNG" : "JPEG");
  const safeImage = (url: string | null | undefined, x: number, yy: number, w: number, h: number) => {
    if (!url) return false;
    try {
      // Seitenverhältnis beibehalten, im Rahmen mittig einpassen
      const pr = doc.getImageProperties(url);
      const k = Math.min(w / (pr.width || 1), h / (pr.height || 1));
      const iw = (pr.width || 1) * k, ih = (pr.height || 1) * k;
      doc.addImage(url, fmtImg(url), x + (w - iw) / 2, yy + (h - ih) / 2, iw, ih);
      return true;
    } catch {
      return false;
    }
  };
  const dims = async (url: string) => {
    try {
      const i = await loadImage(url);
      return { w: i.width || 1, h: i.height || 1 };
    } catch {
      return { w: 4, h: 3 };
    }
  };

  const INQUIRY_TITLE = "Unverbindliche Anfrage für ein individuelles Angebot";
  const header = (first: boolean) => {
    doc.setFillColor(...BRAND).rect(0, 0, W, 4, "F");
    doc.setFillColor(...ACCENT).rect(0, 4, W, 1, "F");
    if (first) {
      safeImage(d.images.logo, M, 10, 34, 21);
      doc.setFont("helvetica", "bold").setFontSize(18).setTextColor(...BRAND);
      doc.text("Mähroboter-Planung", W - M, 18, { align: "right" });
      doc.setFont("helvetica", "normal").setFontSize(9).setTextColor(100);
      doc.text(clean(`${INQUIRY_TITLE} · Nr. ${d.number}`), W - M, 24, { align: "right" });
      doc.text(clean(`${d.createdAt.toLocaleDateString("de-AT")}, ${d.createdAt.toLocaleTimeString("de-AT", { hour: "2-digit", minute: "2-digit" })} Uhr`), W - M, 28.5, { align: "right" });
      y = 40;
    } else {
      doc.setFont("helvetica", "bold").setFontSize(9).setTextColor(...BRAND).text("Mähroboter-Planung", M, 12);
      doc.setFont("helvetica", "normal").setTextColor(120).text(clean(`Anfrage ${d.number}`), W - M, 12, { align: "right" });
      y = 22;
    }
  };
  const footer = () => {
    const n = doc.getNumberOfPages();
    for (let i = 1; i <= n; i++) {
      doc.setPage(i);
      doc.setDrawColor(220).setLineWidth(0.2).line(M, 284, W - M, 284);
      doc.setFont("helvetica", "normal").setFontSize(7.5).setTextColor(120);
      doc.text(clean(`${d.company.brand} · ${d.company.legalName} · ${d.company.street}, ${d.company.city} · ${d.company.email}`), M, 288);
      doc.setFontSize(6.5).text(clean(`Impressum: ${LEGAL_BASE}/impressum · Datenschutz: ${LEGAL_BASE}/datenschutz`), M, 292);
      doc.setFontSize(7.5);
      doc.text(`Seite ${i} von ${n}`, W - M, 289, { align: "right" });
    }
  };
  const need = (h: number) => {
    if (y + h > BOTTOM) {
      doc.addPage();
      header(false);
    }
  };
  const h2 = (t: string, minFollow = 20) => {
    y += 3;
    need(10 + minFollow);
    doc.setFillColor(...BRAND).rect(M, y - 4.2, 1.4, 5.6, "F");
    doc.setFont("helvetica", "bold").setFontSize(12).setTextColor(...BRAND);
    doc.text(clean(t), M + 4, y);
    y += 6;
  };
  const para = (t: string, size = 9.5, color: number | [number, number, number] = 50, style: "normal" | "bold" | "italic" = "normal") => {
    doc.setFont("helvetica", style).setFontSize(size);
    if (Array.isArray(color)) doc.setTextColor(...color);
    else doc.setTextColor(color);
    const lines = doc.splitTextToSize(clean(t), CW);
    const lh = size * 0.42;
    need(lines.length * lh + 1);
    doc.text(lines, M, y);
    y += lines.length * lh + 1.8;
  };
  /** zweispaltige Tabelle mit Zebrastreifen */
  const table = (rows: [string, string][], col = 62, opts: { right?: boolean; total?: number } = {}) => {
    doc.setFontSize(9.5);
    rows.forEach(([k, v], idx) => {
      const isTotal = opts.total === idx;
      const lines = doc.splitTextToSize(clean(v), CW - col - 4);
      const h = lines.length * 4.2 + 2.6;
      need(h);
      if (isTotal) {
        doc.setFillColor(...BRAND).rect(M, y - 4, CW, h, "F");
      } else if (idx % 2 === 0) {
        doc.setFillColor(244, 248, 248).rect(M, y - 4, CW, h, "F");
      }
      doc.setFont("helvetica", isTotal ? "bold" : "normal").setTextColor(isTotal ? 255 : 95);
      doc.text(clean(k), M + 2.5, y);
      doc.setFont("helvetica", "bold").setTextColor(isTotal ? 255 : 35);
      if (opts.right) doc.text(lines, W - M - 2.5, y, { align: "right" });
      else doc.text(lines, M + col, y);
      y += h;
    });
    y += 3;
  };
  const image = async (url: string, maxH: number, caption?: string) => {
    const { w: iw, h: ih } = await dims(url);
    const h = Math.min(maxH, (CW * ih) / iw);
    const w = (h * iw) / ih;
    need(h + (caption ? 8 : 4));
    const x = M + (CW - w) / 2;
    safeImage(url, x, y, w, h);
    doc.setDrawColor(210).setLineWidth(0.2).rect(x, y, w, h);
    y += h + 3;
    if (caption) para(caption, 8, 110, "italic");
  };

  header(true);

  // ---------- Seite 1: Überblick ----------
  doc.setFont("helvetica", "bold").setFontSize(13).setTextColor(40);
  doc.text(clean(`Planung für ${d.customer.name}`), M, y);
  y += 5;
  doc.setFont("helvetica", "normal").setFontSize(9.5).setTextColor(100);
  doc.text(doc.splitTextToSize(clean(d.address), CW), M, y);
  y += 7;

  // Kennzahlen
  const tiles: { label: string; value: string; color?: [number, number, number] }[] = [
    { label: "Mähfläche", value: `${fmt0(d.areas.netM2)} m²` },
    d.slopeCustomer
      ? { label: "Gelände (Angabe Kunde)", value: d.slopeCustomer.title }
      : { label: "Steigung (95 % der Fläche)", value: d.slope ? `bis ${fmt1(d.slope.p95Percent)} %` : "vor Ort prüfen" },
    { label: "Eignung", value: RISK_TEXT[d.recommendation.risk], color: RISK_COLOR[d.recommendation.risk] },
  ];
  const tw = (CW - 8) / 3;
  tiles.forEach((t, i) => {
    const x = M + i * (tw + 4);
    doc.setFillColor(244, 248, 248).roundedRect(x, y, tw, 17, 2, 2, "F");
    if (t.color) doc.setFillColor(...t.color).circle(x + 5, y + 11.2, 2, "F");
    doc.setFont("helvetica", "normal").setFontSize(8).setTextColor(100).text(clean(t.label), x + 3, y + 5.5);
    doc.setFont("helvetica", "bold").setFontSize(13).setTextColor(35).text(clean(t.value), x + (t.color ? 9 : 3), y + 12.5);
  });
  y += 23;
  para(d.recommendation.riskText, 9.5, 60, "bold");

  // Empfehlung mit Foto
  const c = d.recommendation.chosen;
  if (c) {
    h2(c.isPrimary ? "Unsere Empfehlung" : "Vom Kunden gewähltes Modell", 50);
    const boxY = y - 1;
    const imgW = 58, imgH = 43.5;
    doc.setDrawColor(215).setLineWidth(0.3).roundedRect(M, boxY, CW, imgH + 6, 2, 2, "S");
    const hasImg = safeImage(d.images.product, M + 3, boxY + 3, imgW, imgH);
    if (!hasImg) {
      doc.setFillColor(240, 240, 240).rect(M + 3, boxY + 3, imgW, imgH, "F");
      doc.setFont("helvetica", "normal").setFontSize(8).setTextColor(140).text("Kein Foto", M + 3 + imgW / 2, boxY + 3 + imgH / 2, { align: "center" });
    }
    const tx = M + imgW + 8;
    let ty = boxY + 7;
    if (d.images.brand) {
      const { w: bw, h: bh } = await dims(d.images.brand);
      const lh = 6, lw = Math.min(32, (lh * bw) / bh);
      safeImage(d.images.brand, tx, ty - 3, lw, (lw * bh) / bw);
      ty += 7;
    }
    doc.setFont("helvetica", "bold").setFontSize(13).setTextColor(35);
    const nameLines = doc.splitTextToSize(clean(c.name), W - M - tx - 3);
    doc.text(nameLines, tx, ty);
    ty += nameLines.length * 5.5 + 1;
    doc.setFont("helvetica", "normal").setFontSize(8.5).setTextColor(90);
    for (const [k, v] of c.specs.slice(0, 4)) {
      doc.text(clean(`${k}: ${v}`), tx, ty);
      ty += 4;
    }
    if (d.priceCents != null) {
      doc.setFont("helvetica", "bold").setFontSize(15).setTextColor(...ACCENT);
      doc.text(clean(eur(d.priceCents)), W - M - 4, boxY + imgH + 2, { align: "right" });
      doc.setFont("helvetica", "normal").setFontSize(7.5).setTextColor(110).text("UVP inkl. MwSt.", W - M - 4, boxY + imgH + 5.2, { align: "right" });
    }
    y = boxY + imgH + 6 + 3;
    if (d.productCredit) para(`Bild: ${d.productCredit}`, 7, 140);
    y += 2;
  }

  // Kosten
  h2("Kostenschätzung", 30);
  const totalIdx = d.estimate.findIndex((e) => e.label.startsWith("Summe"));
  table(d.estimate.map((e) => [e.label, e.value]), 62, { right: true, total: totalIdx >= 0 ? totalIdx : undefined });
  para(
    "Unverbindliche Kostenschätzung: UVP der Hersteller inkl. 20 % USt. Technische Machbarkeit und endgültiges Angebot bestätigt LET'S DOIT ROTH nach Prüfung bzw. Besichtigung.",
    8,
    110,
  );

  // Kontakt
  h2("Kontakt", 25);
  table([
    ["Name", d.customer.name],
    ["E-Mail", d.customer.email],
    ...(d.customer.phone ? ([["Telefon", d.customer.phone]] as [string, string][]) : []),
    ["Installationsadresse", d.address],
    ...(d.parcels.length ? ([["Grundstück(e)", d.parcels.join("; ")]] as [string, string][]) : []),
    ...(d.wishes.length ? ([["Wünsche", d.wishes.join(", ")]] as [string, string][]) : []),
  ]);
  if (d.customer.message) para(`Nachricht: ${d.customer.message}`, 9.5, 50, "italic");

  // ---------- Gartenplan ----------
  doc.addPage();
  header(false);
  h2("Gartenplan", 100);
  if (d.images.plan) await image(d.images.plan, 115, "Grün = eingezeichnete Mähfläche. Alles, was nicht grün eingezeichnet ist, wird nicht gemäht.");
  else para("Grün eingezeichnet = Mähfläche. Nicht eingezeichnete Flächen werden nicht gemäht.", 9, 90, "italic");
  table([
    ["Netto-Mähfläche", `${fmt0(d.areas.netM2)} m²`],
    ...(d.areas.parcelM2 ? ([["Grundstücksfläche", `${fmt0(d.areas.parcelM2)} m²`]] as [string, string][]) : []),
    ["Mähzonen", d.areas.zones.map((z) => `${z.name} ${fmt0(z.netM2)} m²`).join(", ") || "–"],
    ["Umfang Mähfläche", `${fmt0(d.areas.perimeterM)} m`],
    ["Begrenzungskabel (Schätzung)", d.areas.wireM ? `ca. ${fmt0(d.areas.wireM)} m (nur bei Modellen mit Kabel)` : "–"],
    ["Hindernisse", d.obstacles.map((o) => (o.count > 1 ? `${o.count}× ${o.label}` : o.label)).join(", ") || "keine"],
  ]);

  // ---------- Gelände ----------
  h2("Gelände und Steigung", d.slope && d.images.slope ? 110 : 30);
  if (d.slopeCustomer)
    para(
      `Vom Kunden korrigiert: Der Kunde schätzt seine Mähfläche als „${d.slopeCustomer.title}“ ein. Die Empfehlung rechnet daher mit ${fmt1(d.slopeCustomer.percent)} % Steigung statt mit den unten erkannten Werten. Bitte bei der Besichtigung prüfen.`,
    );
  if (d.slope) {
    if (d.images.slope) await image(d.images.slope, 95);
    need(10);
    y += 2;
    let x = M;
    doc.setFontSize(8.5);
    for (const sc of SLOPE_CLASSES) {
      const rgb = [1, 3, 5].map((i) => parseInt(sc.color.slice(i, i + 2), 16)) as [number, number, number];
      doc.setFillColor(...rgb).roundedRect(x, y - 3, 4, 4, 0.8, 0.8, "F");
      doc.setFont("helvetica", "normal").setTextColor(60).text(clean(sc.label), x + 5.5, y);
      x += 36;
    }
    y += 6;
    table([
      ["Durchschnitt", `${fmt1(d.slope.meanPercent)} %`],
      ["95 % der Fläche bis", `${fmt1(d.slope.p95Percent)} %`],
      ["Steilste Stellen", `${fmt1(d.slope.maxPercent)} %`],
      ...(d.slope.edgeP95Percent != null ? ([["Rand der Mähfläche bis", `${fmt1(d.slope.edgeP95Percent)} %`]] as [string, string][]) : []),
      ...(d.slopeCustomer ? ([["Einschätzung Kunde", `${d.slopeCustomer.title} (gerechnet mit ${fmt1(d.slopeCustomer.percent)} %)`]] as [string, string][]) : []),
      ["Datenqualität", `${d.slope.quality}${d.slope.dataDate ? `, Stand ${d.slope.dataDate}` : ""}`],
    ]);
  } else para("Für die Mähfläche liegen keine Geländedaten vor. Die Steigung wird bei der Besichtigung geprüft.");

  // ---------- Modell im Detail ----------
  if (c) {
    h2(`Modell im Detail: ${c.name}`, 30);
    table(c.specs);
    for (const p of c.pros) para(`+  ${p}`, 9, [46, 125, 50]);
    for (const w of c.warnings) para(`!  ${w}`, 9, [190, 90, 20]);
    y += 1;
  }
  if (d.recommendation.alternatives.length) para(`Weitere passende Modelle: ${d.recommendation.alternatives.join(", ")}`, 9, 80);

  h2("Hinweise und Quellen", 15);
  para(
    "Grundstücksgrenzen, Gebäude und Flächen sind aus amtlichen Geodaten und Luftbildern abgeleitet und können ungenau oder veraltet sein. Herstellerangaben laut offiziellen Herstellerseiten. Diese Planung ersetzt keine Besichtigung vor Ort.",
    8.5,
    90,
  );
  para(`Quellen: ${SOURCES_SHORT}. Kataster und Höhenmodell: BEV – Bundesamt für Eich- und Vermessungswesen. Produktfotos und Logos: jeweiliger Hersteller. Details: ${LEGAL_BASE}/impressum#quellen`, 8, 110);

  footer();
  return doc.output("blob");
}

const eur = (cents: number) => new Intl.NumberFormat("de-AT", { style: "currency", currency: "EUR" }).format(cents / 100);

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((res, rej) => {
    const i = new Image();
    i.onload = () => res(i);
    i.onerror = rej;
    i.src = url;
  });
}

/** Anfragenummer wie beim Biegekonfigurator: im Browser erzeugt, nicht gespeichert */
export function inquiryNumber(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, "0");
  const rnd = Math.floor(Math.random() * 36 ** 4).toString(36).toUpperCase().padStart(4, "0");
  return `MR-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${rnd}`;
}
