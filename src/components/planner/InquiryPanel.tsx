"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { COMPANY } from "@/lib/config/company";
import { DEFAULT_LOGO, useLogoSrc } from "@/components/BrandLogo";
import type { AreaResult } from "@/lib/geo/area";
import { obstacleMeta } from "@/lib/geo/catalog";
import { buildInquiryPdf, inquiryNumber, type InquiryPdfData } from "@/lib/pdf/inquiry-pdf";
import { formatEUR } from "@/lib/pricing/estimate";
import { installationCents, installationNote } from "@/lib/pricing/installation";
import { BRAND_LOGOS } from "@/lib/products/images";
import { useCatalog } from "./useCatalog";
import { formatMowTime, mowHours } from "@/lib/recommend/mowtime";
import { recommend } from "@/lib/recommend/engine";
import { recommendationInput } from "./RecommendationPanel";
import { effectiveSlope, slopeKey } from "./SlopePanel";
import type { PlanState } from "./usePlanState";

const fmt0 = new Intl.NumberFormat("de-AT", { maximumFractionDigits: 0 });
const fmt1 = new Intl.NumberFormat("de-AT", { maximumFractionDigits: 1 });
const NAV: Record<string, string> = { wire: "Begrenzungskabel", rtk: "Satellit (RTK)", vision: "Kamera" };
const QUALITY: Record<string, string> = { hoch: "hoch", eingeschraenkt: "eingeschränkt", unzureichend: "nicht ausreichend" };

type Props = {
  state: PlanState;
  areas: AreaResult;
  /** Kartenbild für das PDF: Plan bzw. Steigung */
  captureMap: (mode: "plan" | "slope") => Promise<string | null>;
};

type Status = { kind: "idle" } | { kind: "working"; text: string } | { kind: "sent"; number: string; pdf: Blob } | { kind: "fallback"; number: string; pdf: Blob; reason: string };

export default function InquiryPanel({ state, areas, captureMap }: Props) {
  const { products, rules } = useCatalog();
  const logoSrc = useLogoSrc();
  const [form, setForm] = useState({ name: "", email: "", phone: "", message: "", address: state.address?.label ?? "", consent: false, website: "" });
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const [touched, setTouched] = useState(false);

  const input = recommendationInput(state, areas);
  const rec = useMemo(() => (products ? recommend(products, input, rules) : null), [products, rules, JSON.stringify(input)]); // eslint-disable-line react-hooks/exhaustive-deps

  const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim());
  const valid = form.name.trim().length >= 2 && emailOk && form.address.trim().length > 3 && form.consent;

  async function submit() {
    setTouched(true);
    if (!valid || !rec) return;
    const number = inquiryNumber();
    setStatus({ kind: "working", text: "Planung wird als PDF erstellt …" });
    const sl = state.slope?.forKey === slopeKey(state) ? state.slope : null;
    const eff = effectiveSlope(state);
    const plan = await captureMap("plan");
    const slopeImg = sl?.heatmap ? await captureMap("slope") : null;
    const logo = (await toDataUrl(logoSrc)) ?? (await toDataUrl(DEFAULT_LOGO));

    const all = [rec.primary, ...rec.alternatives, ...rec.restricted];
    const chosenE = all.find((e) => e?.product.id === state.selectedProductId) ?? rec.primary ?? null;
    const p = chosenE?.product;
    const obstacleGroups = new Map<string, { label: string; count: number; areaM2: number }>();
    for (const o of state.plan.obstacles.filter((x) => x.confirmed || x.source === "user" || x.source === "staff")) {
      const label = obstacleMeta(o.kind).label;
      const g = obstacleGroups.get(label) ?? { label, count: 0, areaM2: 0 };
      g.count++;
      obstacleGroups.set(label, g);
    }
    const travel = state.travel?.result;
    const estimate: { label: string; value: string }[] = [
      { label: "Mähroboter (UVP)", value: p?.priceCents != null ? formatEUR(p.priceCents) : "Angebot durch ROTH" },
      { label: "Installation", value: p ? `${formatEUR(installationCents(p.installationCents))}${installationNote(p.installationCents) ? ` (${installationNote(p.installationCents)})` : ""}` : "nach Besichtigung" },
      {
        label: "Anfahrt",
        value: !travel ? "wird kalkuliert" : travel.status === "calculated" ? `${formatEUR(travel.amountCents)} (${fmt1.format(travel.totalKm)} km hin und zurück)` : travel.status === "outside_area" ? "individuell" : "wird kalkuliert",
      },
    ];
    if (p?.priceCents != null) {
      const t = travel?.status === "calculated" ? travel.amountCents : null;
      estimate.push({ label: t == null ? "Summe (ohne Anfahrt)" : "Summe", value: formatEUR(p.priceCents + installationCents(p.installationCents) + (t ?? 0)) });
    }
    const wishes = [
      state.noPreference || !state.manufacturers.length ? "keine Herstellerpräferenz" : `Hersteller: ${state.manufacturers.join(", ")}`,
      state.wirePreference === "wire" ? "mit Begrenzungskabel" : state.wirePreference === "wireless" ? "kabellos" : "Kabel oder kabellos egal",
    ];

    const data: InquiryPdfData = {
      number,
      createdAt: new Date(),
      customer: { name: form.name.trim(), email: form.email.trim(), phone: form.phone.trim() || undefined, message: form.message.trim() || undefined },
      address: form.address.trim(),
      parcels: state.plan.parcels.map((x) => x.label),
      areas: { netM2: areas.netMowingM2, parcelM2: areas.parcelM2, perimeterM: areas.perimeterM, wireM: areas.boundaryWireEstimateM, zones: areas.zones.map((z) => ({ name: z.name, netM2: z.netM2 })) },
      obstacles: [...obstacleGroups.values()],
      slope: sl
        ? {
            meanPercent: sl.terrain.stats.meanPercent,
            p95Percent: sl.terrain.stats.p95Percent,
            maxPercent: sl.terrain.stats.maxPlausiblePercent,
            edgeP95Percent: sl.edge.sampleCount ? sl.edge.p95Percent : null,
            quality: QUALITY[sl.terrain.quality] ?? sl.terrain.quality,
            dataDate: sl.terrain.dataDate,
          }
        : null,
      slopeCustomer: eff?.corrected ? { title: eff.corrected.title, percent: eff.corrected.percent } : null,
      recommendation: {
        risk: rec.risk,
        riskText: rec.riskText,
        chosen:
          chosenE && p
            ? {
                name: `${p.manufacturer} ${p.model}`,
                isPrimary: chosenE.product.id === rec.primary?.product.id,
                specs: [
                  ["Fläche laut Hersteller", p.maxAreaM2 != null ? `${fmt0.format(p.maxAreaM2)} m²` : "unbekannt"],
                  ["Steigung laut Hersteller", p.maxSlopePercent != null ? `${p.maxSlopePercent} %${p.maxEdgeSlopePercent != null ? ` (Rand ${p.maxEdgeSlopePercent} %)` : ""}` : "unbekannt"],
                  ["Navigation", p.navigation.map((n) => NAV[n]).join(", ")],
                  ...((): [string, string][] => {
                    const h = mowHours(areas.netMowingM2, p.areaPerHourM2);
                    return h != null ? [["Mähzeit (theoretisch)", `${formatMowTime(h)} je Durchgang (${fmt0.format(areas.netMowingM2)} m² ÷ ${p.areaPerHourM2} m²/h inkl. Ladepausen)`]] : [];
                  })(),
                  ["Auslastung inkl. Reserve", chosenE.utilization != null ? `${fmt0.format(chosenE.utilization * 100)} % (Reserve ${chosenE.reservePercent} %)` : "unbekannt"],
                  ["Artikelnummer", p.articleNumber ?? "–"],
                ],
                pros: chosenE.pros,
                warnings: chosenE.warnings,
              }
            : null,
        alternatives: rec.alternatives.filter((e) => e.product.id !== p?.id).map((e) => `${e.product.manufacturer} ${e.product.model}`),
      },
      wishes,
      estimate,
      images: { plan, slope: slopeImg, logo },
      company: { brand: COMPANY.brand, legalName: COMPANY.legalName, street: COMPANY.street, city: `${COMPANY.postcode} ${COMPANY.city}`, email: COMPANY.email, website: COMPANY.website },
    };
    if (p) {
      const pi = p.image;
      data.images.product = pi ? await toDataUrl(pi.src, "image/jpeg") : null;
      data.productCredit = pi?.credit ?? undefined;
      const bl = BRAND_LOGOS[p.manufacturer as keyof typeof BRAND_LOGOS];
      data.images.brand = bl ? await toDataUrl(bl, "image/png", 400) : null;
      data.priceCents = p.priceCents;
    }
    const pdf = await buildInquiryPdf(data);

    setStatus({ kind: "working", text: "Anfrage wird gesendet …" });
    // Versand wie beim Biegekonfigurator: formsubmit.co leitet die Anfrage samt PDF per E-Mail an ROTH weiter.
    // Auf unserem Webspace wird nichts gespeichert.
    if (form.website) return setStatus({ kind: "sent", number, pdf }); // Honeypot: Bots bekommen „Danke“, es wird nichts gesendet
    const rows: [string, string][] = [
      ["Anfrage-Nr.", number],
      ["Name", data.customer.name],
      ["E-Mail", data.customer.email],
      ["Telefon", form.phone.trim() || "–"],
      ["Installationsadresse", data.address],
      ["Nachricht", form.message.trim() || "–"],
      ["Mähfläche", `${fmt0.format(areas.netMowingM2)} m²`],
      ["Steigung", (sl ? `erkannt bis ${fmt0.format(sl.terrain.stats.p95Percent)} % (einzeln ${fmt0.format(sl.terrain.stats.maxPlausiblePercent)} %)` : "unbekannt") + (eff?.corrected ? ` · vom Kunden korrigiert: ${eff.corrected.title}` : "")],
      ["Bewertung", `${{ green: "Grün", yellow: "Gelb", red: "Rot" }[rec.risk]} – ${rec.riskText}`],
      ["Modell", data.recommendation.chosen?.name ?? "keines passend"],
      ["Wünsche", wishes.join(", ") || "–"],
      ...estimate.map((e): [string, string] => [e.label, e.value]),
      ["Einwilligung Datenverarbeitung", "ja"],
    ];
    const fd = new FormData();
    for (const [k, v] of rows) fd.append(k, v);
    fd.append("_subject", `Unverbindliche Anfrage für ein individuelles Angebot – Mähroboter ${number} – ${data.customer.name}`);
    fd.append("_replyto", data.customer.email);
    fd.append("_template", "table");
    fd.append("_captcha", "false");
    fd.append("attachment", new File([pdf], `Maehroboter-Planung-${number}.pdf`, { type: "application/pdf" }));
    try {
      // no-cors: Antwort ist nicht lesbar; ein Netzwerkfehler landet im catch
      await fetch(`https://formsubmit.co/${COMPANY.inquiryEmail}`, { method: "POST", body: fd, mode: "no-cors" });
      setStatus({ kind: "sent", number, pdf });
    } catch {
      setStatus({ kind: "fallback", number, pdf, reason: "offline" });
    }
  }

  if (status.kind === "sent")
    return (
      <div className="space-y-4">
        <h2 className="text-xl font-bold">Vielen Dank!</h2>
        <p className="rounded-2xl bg-lawn-light p-4 text-sm">
          Ihre Anfrage <strong>{status.number}</strong> wurde an uns gesendet. Wir melden uns in Kürze bei Ihnen.
        </p>
        <button onClick={() => download(status.pdf, status.number)} className="w-full rounded-xl bg-brand px-4 py-3 font-bold text-white">
          PDF für meine Unterlagen
        </button>
        <p className="text-xs text-anthracite-light">Ihre Planung bleibt nur in diesem Browser gespeichert. Wir speichern keine Planungen.</p>
      </div>
    );

  if (status.kind === "fallback")
    return (
      <div className="space-y-4">
        <h2 className="text-xl font-bold">Fast geschafft</h2>
        <p className="rounded-2xl bg-yellow-50 p-4 text-sm">
          Der automatische Versand hat gerade nicht geklappt. Bitte speichern Sie das PDF und senden Sie es per E-Mail an{" "}
          <a className="underline" href={`mailto:${COMPANY.inquiryEmail}`}>
            {COMPANY.inquiryEmail}
          </a>
          .
        </p>
        <button onClick={() => download(status.pdf, status.number)} className="w-full rounded-xl bg-brand px-4 py-3 font-bold text-white">
          1. PDF speichern
        </button>
        <a
          href={`mailto:${COMPANY.inquiryEmail}?subject=${encodeURIComponent(`Unverbindliche Anfrage für ein individuelles Angebot – Mähroboter ${status.number}`)}&body=${encodeURIComponent(`Guten Tag,\n\nanbei meine Planung ${status.number} (PDF bitte anhängen).\n\n${form.name}\n${form.phone}`)}`}
          className="block w-full rounded-xl border-2 border-brand px-4 py-3 text-center font-bold text-brand"
        >
          2. E-Mail-Programm öffnen
        </a>
      </div>
    );

  const err = (ok: boolean) => (touched && !ok ? "border-red-500" : "border-black/15");
  return (
    <div className="space-y-4">
      <h2 className="text-xl font-bold leading-tight">Unverbindliche Anfrage für ein individuelles Angebot</h2>
      <p className="text-sm text-anthracite-light">Wir schicken Ihre Planung als PDF an LET&apos;S DOIT ROTH und melden uns mit einem Angebot. Ihre Daten werden nur für diese Anfrage verwendet und nicht gespeichert.</p>
      <div className="space-y-3 text-sm">
        <Field label="Name *">
          <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} autoComplete="name" className={`w-full rounded-xl border px-3 py-2.5 ${err(form.name.trim().length >= 2)}`} />
        </Field>
        <Field label="E-Mail *">
          <input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} autoComplete="email" className={`w-full rounded-xl border px-3 py-2.5 ${err(emailOk)}`} />
        </Field>
        <Field label="Telefon">
          <input type="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} autoComplete="tel" className="w-full rounded-xl border border-black/15 px-3 py-2.5" />
        </Field>
        <Field label="Installationsadresse *">
          <input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} autoComplete="street-address" className={`w-full rounded-xl border px-3 py-2.5 ${err(form.address.trim().length > 3)}`} />
        </Field>
        <Field label="Nachricht">
          <textarea value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} rows={3} placeholder="z. B. Wunschtermin, Besonderheiten im Garten" className="w-full rounded-xl border border-black/15 px-3 py-2.5" />
        </Field>
        {/* Honeypot für Bots, für Menschen unsichtbar */}
        <input tabIndex={-1} aria-hidden="true" autoComplete="off" value={form.website} onChange={(e) => setForm({ ...form, website: e.target.value })} className="absolute -left-[9999px] h-0 w-0 opacity-0" name="website" />
        <label className={`flex items-start gap-3 rounded-xl border p-3 ${touched && !form.consent ? "border-red-500" : "border-black/10"}`}>
          <input type="checkbox" checked={form.consent} onChange={(e) => setForm({ ...form, consent: e.target.checked })} className="mt-0.5 h-5 w-5 accent-brand" />
          <span>
            Ich bin einverstanden, dass LET&apos;S DOIT ROTH meine Angaben und die Planung zur Bearbeitung meiner Anfrage verwendet und mich dazu kontaktiert. Die Anfrage wird über den E-Mail-Dienst formsubmit.co (USA) zugestellt; dieser Übermittlung stimme ich ausdrücklich zu. Widerruf jederzeit möglich. Details in der{" "}
            <Link href="/datenschutz" target="_blank" className="underline">
              Datenschutzerklärung
            </Link>
            . *
          </span>
        </label>
      </div>
      {status.kind === "working" ? (
        <div className="animate-pulse rounded-xl bg-surface p-4 text-center text-sm font-medium">{status.text}</div>
      ) : (
        <button onClick={() => void submit()} disabled={!rec} className="w-full rounded-xl bg-accent px-4 py-3.5 font-bold text-white disabled:opacity-40">
          Anfrage mit PDF senden
        </button>
      )}
      {touched && !valid && <p className="text-sm text-red-600">Bitte füllen Sie die markierten Felder aus.</p>}
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block font-medium">{label}</span>
      {children}
    </label>
  );
}

function download(blob: Blob, number: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `Maehroboter-Planung-${number}.pdf`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

async function toDataUrl(url: string, type: "image/png" | "image/jpeg" = "image/png", minWidth = 0): Promise<string | null> {
  try {
    const blob = await fetch(url).then((r) => (r.ok ? r.blob() : Promise.reject()));
    // als PNG über ein Canvas normalisieren (Logo kann SVG/WebP sein)
    const img = await new Promise<HTMLImageElement>((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = rej;
      i.src = URL.createObjectURL(blob);
    });
    const c = document.createElement("canvas");
    const nw = img.naturalWidth || 600, nh = img.naturalHeight || 376;
    const k = minWidth && nw < minWidth ? minWidth / nw : 1;
    c.width = Math.round(nw * k);
    c.height = Math.round(nh * k);
    const ctx = c.getContext("2d")!;
    if (type === "image/jpeg") {
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, c.width, c.height);
    }
    ctx.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL(type, 0.88);
  } catch {
    return null;
  }
}
