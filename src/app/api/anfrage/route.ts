import { NextResponse } from "next/server";
import nodemailer from "nodemailer";
import { z } from "zod";
import { COMPANY } from "@/lib/config/company";
import { limited, NO_STORE } from "@/lib/server/api";

export const runtime = "nodejs";
export const maxDuration = 30;

const MAX_PDF_BYTES = 12 * 1024 * 1024;

const Fields = z.object({
  number: z.string().regex(/^MR-\d{8}-[A-Z0-9]{4}$/),
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(200),
  phone: z.string().trim().max(60).optional().default(""),
  message: z.string().trim().max(3000).optional().default(""),
  address: z.string().trim().max(300),
  consent: z.literal("true"),
  /** Honeypot: muss leer bleiben */
  website: z.string().max(0).optional().default(""),
  /** kurze Übersicht für die Mail-Tabelle */
  summary: z.string().max(20_000).optional().default("[]"),
});

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/**
 * Anfrage versenden: Mail mit Datentabelle und PDF an das Büro.
 * Es wird NICHTS gespeichert (keine Datenbank, keine Datei, kein Log mit Kundendaten).
 *
 * Versand bevorzugt über das PHP-Mail-Skript auf dem World4you-Webspace (MAIL_RELAY_URL, MAIL_RELAY_SECRET, siehe deploy/world4you),
 * sonst per SMTP (SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, MAIL_FROM, INQUIRY_TO).
 * Ohne Konfiguration antwortet die Route mit 503, der Browser bietet dann PDF-Download und Mailprogramm an.
 */
export async function POST(req: Request) {
  const lim = limited(req, "anfrage", 5);
  if (lim) return lim;

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return NextResponse.json({ error: "invalid" }, { status: 400 });
  }
  const parsed = Fields.safeParse(Object.fromEntries([...form.entries()].filter(([, v]) => typeof v === "string")));
  if (!parsed.success) return NextResponse.json({ error: "invalid", fields: parsed.error.issues.map((i) => i.path.join(".")) }, { status: 400 });
  const f = parsed.data;
  if (f.website) return NextResponse.json({ ok: true }, { headers: NO_STORE }); // Bot: still verwerfen

  const pdf = form.get("pdf");
  if (!(pdf instanceof Blob) || pdf.size === 0 || pdf.size > MAX_PDF_BYTES) return NextResponse.json({ error: "pdf" }, { status: 400 });
  const pdfBuf = Buffer.from(await pdf.arrayBuffer());
  if (pdfBuf.subarray(0, 5).toString() !== "%PDF-") return NextResponse.json({ error: "pdf" }, { status: 400 });

  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, MAIL_FROM, MAIL_RELAY_URL, MAIL_RELAY_SECRET } = process.env;
  const relay = !!MAIL_RELAY_URL && (MAIL_RELAY_SECRET?.length ?? 0) >= 32;
  if (!relay && (!SMTP_HOST || !MAIL_FROM)) return NextResponse.json({ error: "mail_unconfigured" }, { status: 503, headers: NO_STORE });
  const to = process.env.INQUIRY_TO || COMPANY.email;

  let summary: [string, string][] = [];
  try {
    const s = JSON.parse(f.summary);
    if (Array.isArray(s)) summary = s.filter((r) => Array.isArray(r) && r.length === 2).map((r) => [String(r[0]).slice(0, 100), String(r[1]).slice(0, 500)] as [string, string]).slice(0, 40);
  } catch {
    /* ohne Übersicht */
  }
  const rows: [string, string][] = [
    ["Anfrage-Nr.", f.number],
    ["Name", f.name],
    ["E-Mail", f.email],
    ["Telefon", f.phone || "–"],
    ["Adresse", f.address],
    ...summary,
    ["Nachricht", f.message || "–"],
  ];
  const html = `<p>Neue Anfrage aus dem Mähroboter-Gartenplaner. Die vollständige Planung steht im angehängten PDF.</p>
<table cellpadding="6" style="border-collapse:collapse;font-family:Arial,sans-serif;font-size:14px">${rows
    .map(([k, v]) => `<tr><td style="border:1px solid #ddd;background:#f5f5f5"><b>${esc(k)}</b></td><td style="border:1px solid #ddd">${esc(v).replace(/\n/g, "<br>")}</td></tr>`)
    .join("")}</table>
<p style="color:#777;font-size:12px">Diese Anfrage wurde nicht gespeichert. Einwilligung zur Kontaktaufnahme wurde erteilt.</p>`;

  const subject = `Mähroboter-Anfrage ${f.number} – ${f.name.replace(/[\r\n]/g, " ")}`;
  const replyTo = `${f.name.replace(/[<>"\r\n,;]/g, "")} <${f.email}>`;
  const filename = `Maehroboter-Planung-${f.number}.pdf`;

  if (relay) {
    // Versand über das Mail-Skript auf dem World4you-Webspace (PHP mail(), kein SMTP-Konto nötig).
    // Empfänger steht fest im Skript, hier wird nur der Inhalt übergeben.
    const body = new FormData();
    body.set("subject", subject);
    body.set("replyTo", replyTo);
    body.set("text", rows.map(([k, v]) => `${k}: ${v}`).join("\n"));
    body.set("html", html);
    body.set("pdf", new Blob([new Uint8Array(pdfBuf)], { type: "application/pdf" }), filename);
    try {
      const r = await fetch(MAIL_RELAY_URL!, { method: "POST", headers: { "X-Relay-Token": MAIL_RELAY_SECRET! }, body, signal: AbortSignal.timeout(20_000) });
      if (!r.ok) throw new Error(String(r.status));
    } catch (e) {
      console.error(`Anfrage ${f.number}: Mail-Skript fehlgeschlagen (${(e as Error).message})`);
      return NextResponse.json({ error: "mail_failed" }, { status: 502, headers: NO_STORE });
    }
    return NextResponse.json({ ok: true, number: f.number }, { headers: NO_STORE });
  }

  try {
    const transport = nodemailer.createTransport({
      host: SMTP_HOST,
      port: Number(SMTP_PORT || 587),
      secure: Number(SMTP_PORT) === 465,
      auth: SMTP_USER ? { user: SMTP_USER, pass: SMTP_PASS } : undefined,
    });
    await transport.sendMail({
      from: MAIL_FROM,
      to,
      replyTo,
      subject,
      text: rows.map(([k, v]) => `${k}: ${v}`).join("\n"),
      html,
      attachments: [{ filename, content: pdfBuf, contentType: "application/pdf" }],
    });
  } catch {
    // keine Kundendaten ins Log schreiben
    console.error(`Anfrage ${f.number}: Mailversand fehlgeschlagen`);
    return NextResponse.json({ error: "mail_failed" }, { status: 502, headers: NO_STORE });
  }
  return NextResponse.json({ ok: true, number: f.number }, { headers: NO_STORE });
}
