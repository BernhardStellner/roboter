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
  recommendation: {
    risk: "green" | "yellow" | "red";
    riskText: string;
    chosen: { name: string; isPrimary: boolean; specs: [string, string][]; pros: string[]; warnings: string[] } | null;
    alternatives: string[];
  };
  wishes: string[];
  estimate: { label: string; value: string }[];
  images: { plan: string | null; slope: string | null; logo: string | null };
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
  const W = 210, M = 15, CW = W - 2 * M;
  let y = 0;

  const header = () => {
    doc.setFillColor(...BRAND);
    doc.rect(0, 0, W, 3, "F");
    if (d.images.logo) {
      try {
        doc.addImage(d.images.logo, "PNG", M, 8, 32, 20);
      } catch {
        /* Logo optional */
      }
    }
    doc.setFont("helvetica", "bold").setFontSize(15).setTextColor(40);
    doc.text("Mähroboter-Planung", W - M, 15, { align: "right" });
    doc.setFont("helvetica", "normal").setFontSize(9).setTextColor(90);
    doc.text(clean(`Anfrage ${d.number} · ${d.createdAt.toLocaleDateString("de-AT")} ${d.createdAt.toLocaleTimeString("de-AT", { hour: "2-digit", minute: "2-digit" })}`), W - M, 21, { align: "right" });
    y = 34;
  };
  const footer = () => {
    const n = doc.getNumberOfPages();
    for (let i = 1; i <= n; i++) {
      doc.setPage(i);
      doc.setFont("helvetica", "normal").setFontSize(7.5).setTextColor(120);
      doc.text(clean(`${d.company.brand} · ${d.company.legalName} · ${d.company.street}, ${d.company.city} · ${d.company.email}`), M, 290);
      doc.text(`Seite ${i} von ${n}`, W - M, 290, { align: "right" });
    }
  };
  const need = (h: number) => {
    if (y + h > 280) {
      doc.addPage();
      header();
    }
  };
  const h2 = (t: string) => {
    need(12);
    doc.setFont("helvetica", "bold").setFontSize(11.5).setTextColor(...BRAND);
    doc.text(clean(t), M, y);
    y += 2;
    doc.setDrawColor(...BRAND).setLineWidth(0.3).line(M, y, W - M, y);
    y += 5;
  };
  const para = (t: string, size = 9.5, color = 50) => {
    doc.setFont("helvetica", "normal").setFontSize(size).setTextColor(color);
    const lines = doc.splitTextToSize(clean(t), CW);
    need(lines.length * size * 0.42 + 1);
    doc.text(lines, M, y);
    y += lines.length * size * 0.42 + 1.5;
  };
  const table = (rows: [string, string][], col = 62) => {
    doc.setFontSize(9.5);
    for (const [k, v] of rows) {
      const lines = doc.splitTextToSize(clean(v), CW - col);
      need(lines.length * 4.2 + 0.8);
      doc.setFont("helvetica", "normal").setTextColor(100);
      doc.text(clean(k), M, y);
      doc.setFont("helvetica", "bold").setTextColor(40);
      doc.text(lines, M + col, y);
      y += lines.length * 4.2 + 0.8;
    }
    y += 2;
  };
  const image = async (url: string, maxH: number) => {
    const img = await loadImage(url);
    const h = Math.min(maxH, (CW * img.height) / img.width);
    const w = (h * img.width) / img.height;
    need(h + 3);
    doc.addImage(url, "JPEG", M + (CW - w) / 2, y, w, h);
    doc.setDrawColor(200).setLineWidth(0.2).rect(M + (CW - w) / 2, y, w, h);
    y += h + 3;
  };

  header();

  // Kunde
  h2("Kontakt");
  table([
    ["Name", d.customer.name],
    ["E-Mail", d.customer.email],
    ...(d.customer.phone ? ([["Telefon", d.customer.phone]] as [string, string][]) : []),
    ["Installationsadresse", d.address],
    ...(d.parcels.length ? ([["Grundstück(e)", d.parcels.join("; ")]] as [string, string][]) : []),
  ]);
  if (d.customer.message) para(`Nachricht: ${d.customer.message}`);

  // Plan
  h2("Gartenplan");
  if (d.images.plan) await image(d.images.plan, 115);
  table([
    ["Netto-Mähfläche", `${fmt0(d.areas.netM2)} m²`],
    ...(d.areas.parcelM2 ? ([["Grundstücksfläche", `${fmt0(d.areas.parcelM2)} m²`]] as [string, string][]) : []),
    ["Mähzonen", d.areas.zones.map((z) => `${z.name} ${fmt0(z.netM2)} m²`).join(", ") || "–"],
    ["Umfang Mähfläche", `${fmt0(d.areas.perimeterM)} m`],
    ["Begrenzungskabel (Schätzung)", d.areas.wireM ? `ca. ${fmt0(d.areas.wireM)} m` : "–"],
    ["Hindernisse", d.obstacles.map((o) => (o.count > 1 ? `${o.count}× ${o.label}` : o.label)).join(", ") || "keine"],
  ]);

  // Gelände
  h2("Gelände und Steigung");
  if (d.slope) {
    if (d.images.slope) await image(d.images.slope, 105);
    // Legende
    need(8);
    let x = M;
    doc.setFontSize(8.5);
    for (const c of SLOPE_CLASSES) {
      const rgb = [1, 3, 5].map((i) => parseInt(c.color.slice(i, i + 2), 16)) as [number, number, number];
      doc.setFillColor(...rgb).rect(x, y - 3, 4, 4, "F");
      doc.setFont("helvetica", "normal").setTextColor(60).text(clean(c.label), x + 5.5, y);
      x += 30;
    }
    y += 6;
    table([
      ["Durchschnitt", `${fmt1(d.slope.meanPercent)} %`],
      ["95 % der Fläche bis", `${fmt1(d.slope.p95Percent)} %`],
      ["Steilste Stellen", `${fmt1(d.slope.maxPercent)} %`],
      ...(d.slope.edgeP95Percent != null ? ([["Rand der Mähfläche bis", `${fmt1(d.slope.edgeP95Percent)} %`]] as [string, string][]) : []),
      ["Datenqualität", `${d.slope.quality}${d.slope.dataDate ? `, Stand ${d.slope.dataDate}` : ""}`],
    ]);
  } else para("Für die Mähfläche liegen keine Geländedaten vor. Die Steigung wird bei der Besichtigung geprüft.");

  // Empfehlung
  h2("Empfehlung");
  need(10);
  doc.setFillColor(...RISK_COLOR[d.recommendation.risk]).roundedRect(M, y - 4, 18, 6, 1.5, 1.5, "F");
  doc.setFont("helvetica", "bold").setFontSize(9).setTextColor(d.recommendation.risk === "yellow" ? 40 : 255).text(RISK_TEXT[d.recommendation.risk], M + 9, y, { align: "center" });
  doc.setFont("helvetica", "bold").setFontSize(10).setTextColor(40);
  const rt = doc.splitTextToSize(clean(d.recommendation.riskText), CW - 22);
  doc.text(rt, M + 22, y);
  y += rt.length * 4.4 + 3;
  if (d.wishes.length) para(`Wünsche des Kunden: ${d.wishes.join(", ")}`, 9, 90);
  const c = d.recommendation.chosen;
  if (c) {
    need(10);
    doc.setFont("helvetica", "bold").setFontSize(12).setTextColor(...ACCENT);
    doc.text(clean(`${c.isPrimary ? "Empfohlen" : "Vom Kunden gewählt"}: ${c.name}`), M, y);
    y += 6;
    table(c.specs);
    for (const p of c.pros) para(`+ ${p}`, 9, 60);
    for (const w of c.warnings) para(`! ${w}`, 9, 150);
  }
  if (d.recommendation.alternatives.length) para(`Alternativen: ${d.recommendation.alternatives.join(", ")}`, 9, 80);

  // Kosten
  h2("Kostenschätzung");
  table(d.estimate.map((e) => [e.label, e.value]));
  para(
    "Die angezeigten Preise stellen eine unverbindliche Kostenschätzung dar (UVP der Hersteller, inkl. 20 % USt). Die technische Machbarkeit und das endgültige Angebot werden durch LET'S DOIT ROTH bestätigt.",
    8.5,
    90,
  );

  h2("Hinweise und Quellen");
  para(
    "Grundstücksgrenzen, Gebäude und Flächen sind aus amtlichen Geodaten und Luftbildern abgeleitet und können ungenau oder veraltet sein. Herstellerangaben laut offiziellen Herstellerseiten. Diese Planung ersetzt keine Besichtigung vor Ort.",
    8.5,
    90,
  );
  para("Quellen: Luftbild basemap.at (CC BY 4.0); Kataster und Höhenmodell BEV – Bundesamt für Eich- und Vermessungswesen (CC BY 4.0).", 8, 110);

  footer();
  return doc.output("blob");
}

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
