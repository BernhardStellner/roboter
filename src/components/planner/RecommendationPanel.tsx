"use client";
import { apiFetch } from "@/lib/local-api";
import { useEffect, useMemo } from "react";
import type { AreaResult } from "@/lib/geo/area";
import { formatEUR } from "@/lib/pricing/estimate";
import { installationCents, installationNote } from "@/lib/pricing/installation";
import type { TravelCostResult } from "@/lib/pricing/travel";
import type { Product } from "@/lib/products/types";
import { recommend, type Evaluation, type Recommendation } from "@/lib/recommend/engine";
import { BRAND_LOGOS } from "@/lib/products/images";
import { useCatalog } from "./useCatalog";
import { formatMowTime, mowHours } from "@/lib/recommend/mowtime";
import { effectiveSlope } from "./SlopePanel";
import type { PlanState } from "./usePlanState";

const fmt0 = new Intl.NumberFormat("de-AT", { maximumFractionDigits: 0 });
const fmt1 = new Intl.NumberFormat("de-AT", { maximumFractionDigits: 1 });

const NAV: Record<string, string> = { wire: "Begrenzungskabel", rtk: "Satellit (RTK)", vision: "Kamera" };
const RISK = {
  green: { cls: "bg-lawn text-white", text: "Grün" },
  yellow: { cls: "bg-yellow-400 text-anthracite", text: "Gelb" },
  red: { cls: "bg-red-600 text-white", text: "Rot" },
};

/** Ziel für die Anfahrt: Adresse, sonst Mittelpunkt von Grundstück oder Mähfläche (gerundet, damit sich der Schlüssel nicht ständig ändert) */
export function travelTarget(state: PlanState): [number, number] | null {
  if (state.address?.position) return state.address.position as [number, number];
  const pts = (state.plan.parcels.length ? state.plan.parcels : state.plan.zones).flatMap((x) => x.polygon[0]);
  if (!pts.length) return null;
  const lon = pts.reduce((a, p) => a + p[0], 0) / pts.length, lat = pts.reduce((a, p) => a + p[1], 0) / pts.length;
  return [Math.round(lon * 1e5) / 1e5, Math.round(lat * 1e5) / 1e5];
}

export function recommendationInput(state: PlanState, areas: AreaResult) {
  const sl = effectiveSlope(state);
  const confirmed = state.plan.obstacles.filter((o) => o.confirmed || o.source === "user" || o.source === "staff");
  return {
    netMowingM2: areas.netMowingM2,
    zoneCount: state.plan.zones.length,
    slopeP95: sl ? sl.p95 : null,
    slopeMax: sl ? sl.max : null,
    edgeSlopeP95: sl ? sl.edgeP95 : null,
    obstacleCount: confirmed.length,
    treeCount: confirmed.filter((o) => o.kind === "baum").length,
    manufacturers: state.noPreference ? [] : state.manufacturers,
    wirePreference: state.wirePreference,
  };
}

type Props = {
  state: PlanState;
  areas: AreaResult;
  set: (fn: (s: PlanState) => PlanState) => void;
};

export default function RecommendationPanel({ state, areas, set }: Props) {
  const { products, rules } = useCatalog();
  const error = products != null && products.length === 0;

  // Anfahrt (Straßenentfernung × 2 × Kilometersatz), nur wenn Adresse bekannt
  // Ziel: eingegebene Adresse, sonst Mitte des gewählten Grundstücks bzw. der Mähfläche
  const pos = travelTarget(state);
  useEffect(() => {
    if (!pos || state.travel?.forPos === pos.join(",")) return;
    apiFetch(`/api/route?lon=${pos[0]}&lat=${pos[1]}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d) => set((s) => ({ ...s, travel: { forPos: pos.join(","), result: d.travel as TravelCostResult } })))
      .catch(() => set((s) => ({ ...s, travel: { forPos: pos.join(","), result: { status: "pending", reason: "routing_unavailable" } as TravelCostResult } })));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pos?.join(",")]);

  const input = recommendationInput(state, areas);
  const eff = effectiveSlope(state);
  const slopeNote = eff?.corrected
    ? ` · Gelände laut Ihrer Angabe: ${eff.corrected.title.toLowerCase()}`
    : input.slopeP95 != null
      ? ` · Steigung bis ${fmt0.format(input.slopeP95)} % (einzeln ${fmt0.format(input.slopeMax ?? input.slopeP95)} %)`
      : " · Steigung unbekannt";
  const rec: Recommendation | null = useMemo(() => (products ? recommend(products, input, rules) : null), [products, rules, JSON.stringify(input)]); // eslint-disable-line react-hooks/exhaustive-deps

  // Auswahl: Standard = Empfehlung
  const selectedId = state.selectedProductId && rec && [rec.primary, ...rec.alternatives, ...rec.restricted].some((e) => e?.product.id === state.selectedProductId) ? state.selectedProductId : (rec?.primary?.product.id ?? null);
  useEffect(() => {
    if (selectedId !== state.selectedProductId) set((s) => ({ ...s, selectedProductId: selectedId }));
  }, [selectedId, state.selectedProductId, set]);

  if (error) return <p className="rounded-2xl bg-yellow-50 p-4 text-sm">Produktdaten sind gerade nicht erreichbar. Bitte später erneut versuchen.</p>;
  if (!rec) return <div className="animate-pulse rounded-2xl bg-surface p-4 text-sm">Passende Modelle werden gesucht …</div>;

  const choose = (id: string) => set((s) => ({ ...s, selectedProductId: id }));
  const travel = state.travel?.result;

  return (
    <div className="space-y-4">
      <h2 className="text-xl font-bold">Unsere Empfehlung</h2>
      <div className="flex items-start gap-3 rounded-2xl bg-surface p-4 text-sm">
        <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-bold ${RISK[rec.risk].cls}`}>{RISK[rec.risk].text}</span>
        <div>
          <p className="font-semibold">{rec.riskText}</p>
          <p className="mt-1 text-xs text-anthracite-light">
            Mähfläche {fmt0.format(input.netMowingM2)} m² + {rec.reservePercent} % Reserve = {fmt0.format(rec.requiredAreaM2)} m²
            {slopeNote}
            {input.zoneCount > 1 ? ` · ${input.zoneCount} Zonen` : ""}
          </p>
        </div>
      </div>

      {rec.wishNotMet && (
        <p className="rounded-2xl bg-yellow-50 p-3 text-sm">Mit Ihren Wünschen (Hersteller bzw. Kabel/kabellos) passt kein Modell ohne Einschränkung. Wir zeigen daher das technisch beste Modell.</p>
      )}

      {rec.primary && <Card e={rec.primary} label="Empfehlung" selected={selectedId === rec.primary.product.id} onChoose={choose} big areaM2={input.netMowingM2} />}

      {rec.alternatives.length > 0 && (
        <section className="space-y-2">
          <h3 className="text-sm font-semibold">Alternativen</h3>
          <div className="grid gap-3 md:grid-cols-2">
          {rec.alternatives.map((e) => (
            <Card key={e.product.id} e={e} label="Alternative" selected={selectedId === e.product.id} onChoose={choose} areaM2={input.netMowingM2} />
          ))}
          </div>
        </section>
      )}

      {rec.restricted.length > 0 && (
        <details className="rounded-2xl border border-black/10 p-3 text-sm" open={!rec.primary}>
          <summary className="cursor-pointer font-semibold">Möglich mit Einschränkungen ({rec.restricted.length})</summary>
          <div className="mt-2 grid gap-3 md:grid-cols-2">
            {rec.restricted.slice(0, 6).map((e) => (
              <Card key={e.product.id} e={e} label="Mit Einschränkung" selected={selectedId === e.product.id} onChoose={choose} areaM2={input.netMowingM2} />
            ))}
          </div>
        </details>
      )}

      {rec.excluded.length > 0 && (
        <details className="rounded-2xl border border-black/10 p-3 text-sm">
          <summary className="cursor-pointer font-semibold">Nicht geeignet ({rec.excluded.length})</summary>
          <ul className="mt-2 space-y-1 text-xs">
            {rec.excluded.map((e) => (
              <li key={e.product.id}>
                <span className="font-medium">
                  {e.product.manufacturer} {e.product.model}
                </span>
                : {e.exclusions.join(", ")}
              </li>
            ))}
          </ul>
        </details>
      )}

      <section className="rounded-2xl bg-surface p-4 text-sm">
        <h3 className="font-semibold">Kostenschätzung</h3>
        <dl className="mt-2 space-y-1">
          <Row label="Mähroboter" value={priceText(rec, selectedId, "priceCents")} />
          <Row label="Installation" value={priceText(rec, selectedId, "installationCents")} />
          <Row
            label="Anfahrt"
            value={
              !travel
                ? pos
                  ? "wird berechnet …"
                  : "nach Adresse"
                : travel.status === "calculated"
                  ? `${formatEUR(travel.amountCents)} (${fmt1.format(travel.totalKm)} km hin und zurück)`
                  : travel.status === "outside_area"
                    ? "außerhalb des Einsatzgebiets, individuell"
                    : "wird noch kalkuliert"
            }
          />
        </dl>
        {(() => {
          const e = [rec.primary, ...rec.alternatives, ...rec.restricted].find((x) => x?.product.id === selectedId);
          if (!e || e.product.priceCents == null) return null;
          const t = travel?.status === "calculated" ? travel.amountCents : null;
          const sum = e.product.priceCents + installationCents(e.product.installationCents) + (t ?? 0);
          return (
            <div className="mt-2 flex justify-between gap-3 border-t border-black/10 pt-2 text-base">
              <span className="font-semibold">Summe{t == null ? " (ohne Anfahrt)" : ""}</span>
              <span className="font-extrabold">{formatEUR(sum)}</span>
            </div>
          );
        })()}
        <p className="mt-3 text-xs text-anthracite-light">
          Unverbindliche Kostenschätzung. Die technische Machbarkeit und das endgültige Angebot bestätigt LET&apos;S DOIT ROTH. Herstellerangaben laut offiziellen Herstellerseiten, noch nicht von ROTH geprüft.
        </p>
      </section>
    </div>
  );
}

function priceText(rec: Recommendation, id: string | null, key: "priceCents" | "installationCents"): string {
  const e = [rec.primary, ...rec.alternatives, ...rec.restricted].find((x) => x?.product.id === id);
  if (key === "installationCents") return e ? `${formatEUR(installationCents(e.product.installationCents))}${installationNote(e.product.installationCents) ? ` (${installationNote(e.product.installationCents)})` : ""}` : "nach Besichtigung";
  const v = e?.product[key];
  if (v == null) return key === "priceCents" ? "Angebot durch ROTH" : "nach Besichtigung";
  return formatEUR(v);
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-anthracite-light">{label}</dt>
      <dd className="text-right font-medium">{value}</dd>
    </div>
  );
}

/** Produktfoto oder neutrales Symbol, wenn (noch) kein Bild vorliegt */
export function ProductImage({ image, className = "" }: { image?: Product["image"]; className?: string }) {
  const img = image;
  if (!img)
    return (
      <div className={`grid place-items-center rounded-xl bg-surface text-anthracite-light ${className}`} aria-hidden>
        <svg viewBox="0 0 64 40" className="w-1/2 opacity-40" fill="currentColor">
          <path d="M8 26c0-9 9-16 24-16s24 7 24 16v4H8z" />
          <circle cx="16" cy="32" r="6" />
          <circle cx="48" cy="32" r="6" />
        </svg>
      </div>
    );
  return (
    <figure className={`relative overflow-hidden rounded-xl bg-white ${className}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={img.src} alt="" className="h-full w-full object-contain" loading="lazy" />
      {img.credit && <figcaption className="absolute bottom-0 right-0 rounded-tl bg-white/80 px-1 text-[9px] text-anthracite-light">Bild: {img.credit}</figcaption>}
    </figure>
  );
}

function Price({ cents, big }: { cents: number | null; big?: boolean }) {
  if (cents == null) return <p className={`${big ? "text-base" : "text-sm"} font-semibold text-anthracite-light`}>Preis auf Anfrage</p>;
  return (
    <p className="leading-tight">
      <span className={`${big ? "text-2xl" : "text-lg"} font-extrabold text-anthracite`}>{formatEUR(cents)}</span>
      <span className="ml-1 text-[11px] text-anthracite-light">UVP inkl. MwSt.</span>
    </p>
  );
}

function Card({ e, label, selected, onChoose, big, areaM2 }: { e: Evaluation; label: string; selected: boolean; onChoose: (id: string) => void; big?: boolean; areaM2: number }) {
  const p = e.product;
  const hours = mowHours(areaM2, p.areaPerHourM2);
  const util = e.utilization != null ? Math.min(1, e.utilization) : null;
  return (
    <div className={`rounded-2xl border-2 bg-white p-3 text-sm ${selected ? "border-brand" : "border-black/10"}`}>
      <div className={`flex gap-3 ${big ? "max-sm:flex-col" : ""}`}>
        <ProductImage image={p.image} className={big ? "h-40 w-full shrink-0 sm:h-36 sm:w-44" : "h-20 w-24 shrink-0"} />
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-accent-dark">{label}</p>
              {BRAND_LOGOS[p.manufacturer] && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={BRAND_LOGOS[p.manufacturer]} alt={p.manufacturer} className="mt-1 h-4 w-auto" />
              )}
              <p className={`${big ? "text-lg" : ""} font-bold`}>
                {p.manufacturer} {p.model}
              </p>
            </div>
            <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold ${RISK[e.risk].cls}`}>{RISK[e.risk].text}</span>
          </div>
          <div className="mt-1">
            <Price cents={p.priceCents} big={big} />
          </div>
        </div>
      </div>
      <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-0.5 text-xs">
        <dt className="text-anthracite-light">Fläche laut Hersteller</dt>
        <dd>{p.maxAreaM2 != null ? `${fmt0.format(p.maxAreaM2)} m²` : "unbekannt"}</dd>
        <dt className="text-anthracite-light">Steigung</dt>
        <dd>
          {p.maxSlopePercent != null ? `${fmt0.format(p.maxSlopePercent)} %` : "unbekannt"}
          {p.maxEdgeSlopePercent != null ? ` (Rand ${fmt0.format(p.maxEdgeSlopePercent)} %)` : ""}
        </dd>
        <dt className="text-anthracite-light">Mähzeit (theoretisch)</dt>
        <dd title={hours != null ? `${fmt0.format(areaM2)} m² ÷ ${p.areaPerHourM2} m²/h inkl. Ladepausen (${p.areaPerHourBasis ?? ""})` : undefined}>
          {hours != null ? `${formatMowTime(hours)} je Durchgang` : "keine Herstellerangabe"}
        </dd>
        <dt className="text-anthracite-light">Navigation</dt>
        <dd>{p.navigation.map((n) => NAV[n]).join(", ")}</dd>
        {big && (
          <>
            {p.cutWidthCm != null && (
              <>
                <dt className="text-anthracite-light">Schnittbreite</dt>
                <dd>{fmt1.format(p.cutWidthCm)} cm</dd>
              </>
            )}
            {p.cutHeightMm && (
              <>
                <dt className="text-anthracite-light">Schnitthöhe</dt>
                <dd>
                  {p.cutHeightMm[0]}–{p.cutHeightMm[1]} mm
                </dd>
              </>
            )}
            {p.noiseDb != null && (
              <>
                <dt className="text-anthracite-light">Lautstärke</dt>
                <dd>{p.noiseDb} dB</dd>
              </>
            )}
          </>
        )}
      </dl>
      {big && hours != null && (
        <p className="mt-1 text-[11px] text-anthracite-light">
          Mähzeit = Ihre Fläche ÷ {p.areaPerHourM2} m²/h (Herstellerangabe inkl. Ladepausen). Viele Ecken, Hindernisse oder Steigung verlängern sie.
        </p>
      )}
      {util != null && (
        <div className="mt-2">
          <div className="h-1.5 overflow-hidden rounded-full bg-black/10">
            <div className={`h-full ${util > 1 - 1e-9 ? "bg-red-500" : util > 0.85 ? "bg-yellow-400" : "bg-lawn"}`} style={{ width: `${util * 100}%` }} />
          </div>
          <p className="mt-0.5 text-[11px] text-anthracite-light">Auslastung inkl. Reserve: {fmt0.format((e.utilization ?? 0) * 100)} %</p>
        </div>
      )}
      {(e.pros.length > 0 || e.warnings.length > 0) && (
        <ul className="mt-2 space-y-0.5 text-xs">
          {e.pros.slice(0, big ? 5 : 2).map((t) => (
            <li key={t}>✓ {t}</li>
          ))}
          {e.warnings.map((t) => (
            <li key={t} className="text-accent-dark">
              ⚠ {t}
            </li>
          ))}
        </ul>
      )}
      <div className="mt-2 flex items-center justify-between">
        <a href={p.sources[0]?.url} target="_blank" rel="noopener noreferrer" className="text-[11px] text-anthracite-light underline">
          Herstellerangaben
        </a>
        {selected ? (
          <span className="text-xs font-semibold text-brand">✓ ausgewählt</span>
        ) : (
          <button onClick={() => onChoose(p.id)} className="rounded-lg border border-black/15 px-3 py-1 text-xs font-semibold">
            Dieses Modell wählen
          </button>
        )}
      </div>
    </div>
  );
}
