/**
 * CSV für Preise und Verfügbarkeit (Excel: „Speichern unter → CSV UTF-8 (Trennzeichen-getrennt)“).
 * Trennzeichen ; oder , wird erkannt, Beträge in Euro mit Komma oder Punkt.
 * Nur bestehende Produkte werden geändert, nichts wird gelöscht.
 */
import type { Product } from "@/lib/products/types";

export const CSV_COLUMNS = ["id", "hersteller", "modell", "artikelnummer", "uvp_eur", "installation_eur", "aktiv", "verkaufsmodus", "prioritaet", "maehleistung_m2_h", "steigung_prozent", "steigung_rand_prozent"] as const;
const MODES = ["normal", "preferred", "clearance", "do_not_recommend", "unavailable"] as const;

const num = (n: number | null | undefined) => (n == null ? "" : String(n).replace(".", ","));
const eur = (c: number | null) => (c == null ? "" : (c / 100).toFixed(2).replace(".", ","));
const q = (s: string) => (/[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);

export function toCsv(products: Product[]): string {
  const rows = products.map((p) =>
    [p.id, p.manufacturer, p.model, p.articleNumber ?? "", eur(p.priceCents), eur(p.installationCents), p.active ? "ja" : "nein", p.salesMode, String(p.salesPriority), p.areaPerHourM2 == null ? "" : String(p.areaPerHourM2), num(p.maxSlopePercent), num(p.maxEdgeSlopePercent)].map(q).join(";"),
  );
  return "﻿" + [CSV_COLUMNS.join(";"), ...rows].join("\r\n") + "\r\n";
}

function splitLine(line: string, sep: string): string[] {
  const out: string[] = [];
  let cur = "",
    inQ = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQ) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') inQ = false;
      else cur += ch;
    } else if (ch === '"') inQ = true;
    else if (ch === sep) {
      out.push(cur);
      cur = "";
    } else cur += ch;
  }
  out.push(cur);
  return out.map((s) => s.trim());
}

function parseEur(s: string): number | null | undefined {
  if (s === "") return null;
  const n = Number(s.replace(/[€\s]/g, "").replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", "."));
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : undefined;
}

export interface CsvPatch {
  id: string;
  articleNumber?: string | null;
  priceCents?: number | null;
  installationCents?: number | null;
  active?: boolean;
  salesMode?: Product["salesMode"];
  salesPriority?: number;
  areaPerHourM2?: number | null;
  maxSlopePercent?: number | null;
  maxEdgeSlopePercent?: number | null;
}

export function parseCsv(text: string, knownIds: Set<string>): { patches: CsvPatch[]; errors: string[] } {
  const lines = text.replace(/^﻿/, "").split(/\r?\n/).filter((l) => l.trim());
  const errors: string[] = [];
  if (!lines.length) return { patches: [], errors: ["Die Datei ist leer."] };
  const sep = lines[0].includes(";") ? ";" : ",";
  const head = splitLine(lines[0], sep).map((h) => h.toLowerCase());
  const col = (name: string) => head.indexOf(name);
  if (col("id") < 0) return { patches: [], errors: ["Spalte „id“ fehlt. Bitte die exportierte Vorlage verwenden."] };
  const patches: CsvPatch[] = [];
  lines.slice(1).forEach((line, i) => {
    const c = splitLine(line, sep);
    const get = (name: string) => (col(name) >= 0 ? c[col(name)] ?? "" : undefined);
    const id = get("id") ?? "";
    const row = i + 2;
    if (!id && c.every((x) => !x)) return; // leere Excel-Zeile (nur Trennzeichen)
    if (!knownIds.has(id)) {
      errors.push(`Zeile ${row}: Produkt „${id}“ unbekannt, übersprungen.`);
      return;
    }
    const p: CsvPatch = { id };
    const art = get("artikelnummer");
    if (art !== undefined) p.articleNumber = art || null;
    for (const [key, name] of [
      ["priceCents", "uvp_eur"],
      ["installationCents", "installation_eur"],
    ] as const) {
      const v = get(name);
      if (v === undefined) continue;
      const n = parseEur(v);
      if (n === undefined) errors.push(`Zeile ${row}: „${v}“ in ${name} ist kein Betrag.`);
      else p[key] = n;
    }
    const act = get("aktiv")?.toLowerCase();
    if (act) {
      if (["ja", "j", "1", "true", "x"].includes(act)) p.active = true;
      else if (["nein", "n", "0", "false"].includes(act)) p.active = false;
      else errors.push(`Zeile ${row}: aktiv „${act}“ nicht verstanden (ja/nein).`);
    }
    const mode = get("verkaufsmodus");
    if (mode) {
      if ((MODES as readonly string[]).includes(mode)) p.salesMode = mode as Product["salesMode"];
      else errors.push(`Zeile ${row}: Verkaufsmodus „${mode}“ unbekannt.`);
    }
    const prio = get("prioritaet");
    if (prio) {
      const n = Number(prio);
      if (Number.isInteger(n) && n >= 0 && n <= 1000) p.salesPriority = n;
      else errors.push(`Zeile ${row}: Priorität „${prio}“ ungültig (0–1000).`);
    }
    const rate = get("maehleistung_m2_h");
    if (rate !== undefined) {
      const n = Number(rate.replace(",", "."));
      if (rate === "") p.areaPerHourM2 = null;
      else if (Number.isFinite(n) && n >= 1 && n <= 5000) p.areaPerHourM2 = Math.round(n);
      else errors.push(`Zeile ${row}: Mähleistung „${rate}“ ungültig (m² pro Stunde).`);
    }
    for (const [key, name] of [
      ["maxSlopePercent", "steigung_prozent"],
      ["maxEdgeSlopePercent", "steigung_rand_prozent"],
    ] as const) {
      const v = get(name);
      if (v === undefined) continue;
      const n = Number(v.replace("%", "").replace(",", "."));
      if (v === "") p[key] = null;
      else if (Number.isFinite(n) && n >= 0 && n <= 100) p[key] = n;
      else errors.push(`Zeile ${row}: Steigung „${v}“ ungültig (0–100 %).`);
    }
    patches.push(p);
  });
  return { patches, errors };
}

/** Datei lesen: Excel speichert „CSV (Trennzeichen-getrennt)“ in Windows-1252, „CSV UTF-8“ in UTF-8 */
export async function readCsvFile(file: Blob): Promise<string> {
  const buf = await file.arrayBuffer();
  const utf8 = new TextDecoder("utf-8").decode(buf);
  return utf8.includes("\uFFFD") ? new TextDecoder("windows-1252").decode(buf) : utf8;
}
