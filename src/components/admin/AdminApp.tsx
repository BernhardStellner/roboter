"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import BrandLogo, { DEFAULT_LOGO } from "@/components/BrandLogo";
import { toCsv, parseCsv, readCsvFile } from "@/lib/admin/csv";
import { addCustomProduct, adminCall, deleteProduct, downloadText, restoreProduct, saveLegal, saveProductPatches, saveSettings, uploadImage } from "@/lib/admin/client";
import { deletedProducts } from "@/lib/products/merge";
import type { AdminSettings } from "@/lib/admin/types";
import type { Product } from "@/lib/products/types";
import { loadSiteData } from "@/lib/site-data";
import { MANUFACTURERS } from "@/components/planner/usePlanState";
import { LegalLinks } from "@/components/legal/SiteFooter";
import { LEGAL_FIELDS, type LegalInfo } from "@/lib/config/legal";
import { PRIORITY_OPTIONS, PRIORITY_VALUE, priorityOf, type PriorityLevel } from "@/lib/recommend/priority";

type Settings = AdminSettings;
type Row = Pick<Product, "id" | "active" | "salesPriority" | "salesMode" | "priceCents" | "installationCents" | "articleNumber" | "areaPerHourM2" | "maxSlopePercent" | "maxEdgeSlopePercent">;
type Tab = "produkte" | "preise" | "logo" | "import" | "impressum";

/** Verfügbarkeit (ob ein Modell überhaupt empfohlen wird) */
const AVAILABILITY: [Product["salesMode"], string][] = [
  ["normal", "lieferbar"],
  ["clearance", "Abverkauf"],
  ["do_not_recommend", "nicht empfehlen"],
  ["unavailable", "nicht lieferbar"],
];
const availabilityOf = (m: Product["salesMode"]) => (m === "preferred" ? "normal" : m);
const PRIORITY_LEVELS: [PriorityLevel, string][] = PRIORITY_OPTIONS.map((o) => [o.level, o.label]);
function priorityPatch(level: PriorityLevel, mode: Product["salesMode"]): Partial<Row> {
  return { salesPriority: PRIORITY_VALUE[level], ...(mode === "preferred" ? { salesMode: "normal" as const } : {}) };
}
function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <span className="text-[11px] text-anthracite-light">{label}</span>
      {children}
    </div>
  );
}
const NAV_LABEL = { wire: "Kabel", rtk: "Satellit (RTK)", vision: "Kamera" } as const;

const toEur = (c: number | null) => (c == null ? "" : (c / 100).toFixed(2).replace(".", ","));
const fromEur = (s: string): number | null => {
  const t = s.trim().replace(/\./g, "").replace(",", ".");
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : null;
};


export default function AdminApp() {
  const [tab, setTab] = useState<Tab>("produkte");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const flash = useCallback((ok: boolean, text: string) => {
    setMsg({ ok, text });
    setTimeout(() => setMsg(null), 5000);
  }, []);

  return (
    <main className="min-h-dvh bg-surface">
      <header className="sticky top-0 z-10 border-b border-black/5 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-3 px-4 py-3">
          <BrandLogo className="h-9 w-auto max-w-[140px] object-contain" />
          <h1 className="font-bold">Admin</h1>
          <nav className="order-last flex w-full flex-wrap gap-1 md:order-none md:ml-6 md:w-auto">
            {(
              [
                ["produkte", "Produkte"],
                ["preise", "Preisregeln"],
                ["import", "Import / Export"],
                ["logo", "Logo"],
                ["impressum", "Impressum"],
              ] as [Tab, string][]
            ).map(([k, l]) => (
              <button key={k} onClick={() => setTab(k)} className={`whitespace-nowrap rounded-lg px-2.5 py-2 text-sm font-medium ${tab === k ? "bg-brand text-white" : "hover:bg-black/5"}`}>
                {l}
              </button>
            ))}
          </nav>
          <a href="/planer" className="ml-auto text-sm underline">
            Zum Planer
          </a>
          <button
            onClick={async () => {
              await adminCall("logout", {}).catch(() => {});
              location.reload();
            }}
            className="rounded-lg border border-black/15 px-3 py-1.5 text-sm"
          >
            Abmelden
          </button>
        </div>
      </header>
      {msg && (
        <div role="status" className={`fixed bottom-4 left-1/2 z-20 -translate-x-1/2 rounded-xl px-4 py-3 text-sm font-medium shadow-lg ${msg.ok ? "bg-brand text-white" : "bg-red-600 text-white"}`}>
          {msg.text}
        </div>
      )}
      <div className="mx-auto max-w-6xl px-4 py-6">
        {tab === "produkte" && <ProductsTab flash={flash} />}
        {tab === "preise" && <SettingsTab flash={flash} />}
        {tab === "import" && <ImportTab flash={flash} />}
        {tab === "logo" && <LogoTab flash={flash} />}
        {tab === "impressum" && <LegalTab flash={flash} />}
        <LegalLinks className="mt-10" />
      </div>
    </main>
  );
}

type Flash = (ok: boolean, text: string) => void;

// ---------------- Produkte ----------------
function ProductsTab({ flash }: { flash: Flash }) {
  const [products, setProducts] = useState<Product[] | null>(null);
  const [edits, setEdits] = useState<Record<string, Partial<Row>>>({});
  const [filter, setFilter] = useState("");
  const [adding, setAdding] = useState(false);
  const [imgV, setImgV] = useState(0);
  const [confirmDel, setConfirmDel] = useState<string | null>(null);
  const [removed, setRemoved] = useState<{ id: string; name: string }[]>([]);

  const load = useCallback(
    () =>
      loadSiteData(true).then((d) => {
        setProducts(d.products);
        setRemoved(deletedProducts(d.productData));
      }),
    [],
  );

  async function remove(p: Product) {
    try {
      await deleteProduct(p.id);
      setConfirmDel(null);
      setEdits(({ [p.id]: _drop, ...rest }) => rest); // eslint-disable-line @typescript-eslint/no-unused-vars
      await load();
      flash(true, `${p.manufacturer} ${p.model} gelöscht.`);
    } catch (e) {
      flash(false, (e as Error).message);
    }
  }
  async function restore(id: string) {
    try {
      await restoreProduct(id);
      await load();
      flash(true, "Modell wiederhergestellt.");
    } catch (e) {
      flash(false, (e as Error).message);
    }
  }
  useEffect(() => {
    load().catch((e) => flash(false, e.message));
  }, [load, flash]);

  const dirty = Object.keys(edits).length;
  const shown = useMemo(() => {
    const f = filter.trim().toLowerCase();
    return (products ?? []).filter((p) => !f || `${p.manufacturer} ${p.model} ${p.articleNumber ?? ""}`.toLowerCase().includes(f));
  }, [products, filter]);

  const set = (id: string, patch: Partial<Row>) => setEdits((e) => ({ ...e, [id]: { ...e[id], ...patch } }));
  const val = <K extends keyof Row>(p: Product, k: K): Row[K] => (edits[p.id]?.[k] !== undefined ? (edits[p.id][k] as Row[K]) : p[k]);

  async function save() {
    try {
      setProducts(await saveProductPatches(Object.entries(edits).map(([id, e]) => ({ id, ...e }))));
      setEdits({});
      flash(true, `${dirty} Produkt(e) gespeichert.`);
    } catch (e) {
      flash(false, (e as Error).message);
    }
  }

  async function upload(id: string, file: File) {
    try {
      await uploadImage("product", file, id);
      await load();
      setImgV((v) => v + 1);
      flash(true, "Foto gespeichert.");
    } catch (e) {
      flash(false, (e as Error).message);
    }
  }

  if (!products) return <p>Lade Produkte …</p>;
  return (
    <section>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <h2 className="text-xl font-bold">Produkte ({products.length})</h2>
        <input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Suchen …" className="w-full rounded-xl border border-black/15 bg-white px-3 py-2 sm:w-64" />
        <button onClick={() => setAdding((a) => !a)} className="rounded-xl border border-brand px-4 py-2 font-medium text-brand">
          + Produkt anlegen
        </button>
        <button disabled={!dirty} onClick={save} className="ml-auto rounded-xl bg-accent px-5 py-2 font-bold text-white disabled:bg-black/15 disabled:text-black/40">
          {dirty ? `${dirty} Änderung(en) speichern` : "Gespeichert"}
        </button>
      </div>
      {adding && (
        <NewProductForm
          flash={flash}
          onDone={() => {
            setAdding(false);
            load();
          }}
        />
      )}
      <div className="mb-3 grid gap-3 text-sm md:grid-cols-2">
        <div className="rounded-2xl bg-white p-4 shadow-sm">
          <p className="font-semibold">So wird empfohlen</p>
          <ol className="mt-1 list-decimal space-y-0.5 pl-5 text-anthracite-light">
            <li>Nur Modelle, die technisch passen (Fläche mit Reserve, Steigung, Wünsche des Kunden).</li>
            <li>Darunter entscheidet die <strong className="text-anthracite">Priorität</strong>: 1 Top vor 2 Bevorzugt vor 3 Normal vor 4 Nur wenn nötig.</li>
            <li>Bei gleicher Priorität: bessere Passform (Fläche), dann der günstigere Preis.</li>
          </ol>
          <p className="mt-1 text-anthracite-light">Allrad-/Steilhang-Modelle (ab 60 % Steigfähigkeit) rücken nur nach vorne, wenn der Garten mindestens 40 % steil ist.</p>
        </div>
        <div className="rounded-2xl bg-white p-4 shadow-sm text-anthracite-light">
          <p>Preise in Euro inkl. MwSt. Installation leer = Pauschale aus „Preisregeln“. m²/h = Flächenleistung für die Mähzeit.</p>
          <p className="mt-1">„Deaktiviert“ blendet ein Modell aus (wieder aktivierbar), „Löschen“ entfernt es (unten wiederherstellbar), „nicht lieferbar“ und „nicht empfehlen“ werden nie empfohlen.</p>
          {filter.trim() && (
            <label className="mt-2 flex flex-wrap items-center gap-2 text-anthracite">
              Priorität für alle {shown.length} angezeigten Modelle:
              <select
                value=""
                onChange={(e) => {
                  const lv = e.target.value as PriorityLevel;
                  if (lv) for (const p of shown) set(p.id, priorityPatch(lv, val(p, "salesMode")));
                }}
                className="rounded-lg border border-black/15 px-2 py-1"
              >
                <option value="">wählen …</option>
                {PRIORITY_LEVELS.map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
      </div>
      <div className="divide-y divide-black/5 rounded-2xl bg-white shadow-sm">
        {shown.map((p) => (
          <div key={p.id} className={`flex flex-wrap items-end gap-x-3 gap-y-2 p-3 ${edits[p.id] ? "bg-accent/5" : ""} ${val(p, "active") ? "" : "opacity-60"}`}>
            <label className="group relative block h-14 w-16 shrink-0 cursor-pointer self-center overflow-hidden rounded-lg bg-surface" title="Foto hochladen">
              {p.image ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={`${p.image.src}${p.image.src.includes("?") ? "&" : "?"}r=${imgV}`} alt="" className="h-full w-full object-contain" />
              ) : (
                <span className="grid h-full place-items-center text-[10px] text-anthracite-light">kein Foto</span>
              )}
              <span className="absolute inset-0 hidden place-items-center bg-black/50 text-[10px] font-bold text-white group-hover:grid">ändern</span>
              <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={(e) => e.target.files?.[0] && upload(p.id, e.target.files[0])} />
            </label>
            <div className="min-w-[170px] flex-1 basis-[170px] self-center">
              <div className="font-semibold leading-tight">
                {p.manufacturer} {p.model}
              </div>
              <div className="text-xs text-anthracite-light">
                {p.maxAreaM2 != null ? `${p.maxAreaM2.toLocaleString("de-AT")} m²` : "Fläche ?"} · {p.navigation.map((n) => NAV_LABEL[n]).join(", ")}
                {p.custom && " · selbst angelegt"}
              </div>
            </div>
            <Field label="Priorität">
              <select
                value={priorityOf(val(p, "salesPriority"), val(p, "salesMode"))}
                onChange={(e) => set(p.id, priorityPatch(e.target.value as PriorityLevel, val(p, "salesMode")))}
                className="rounded-lg border-2 border-brand/40 px-2 py-1.5 font-semibold"
              >
                {PRIORITY_LEVELS.map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Artikelnr.">
              <input value={val(p, "articleNumber") ?? ""} onChange={(e) => set(p.id, { articleNumber: e.target.value || null })} className="w-28 rounded-lg border border-black/15 px-2 py-1.5" />
            </Field>
            <Field label="UVP €">
              <EuroInput cents={val(p, "priceCents")} onChange={(c) => set(p.id, { priceCents: c })} placeholder="auf Anfrage" />
            </Field>
            <Field label="Installation €">
              <EuroInput cents={val(p, "installationCents")} onChange={(c) => set(p.id, { installationCents: c })} placeholder="Pauschale" />
            </Field>
            <Field label="Steigung % / Rand">
              <div className="flex gap-1">
                <PctInput value={val(p, "maxSlopePercent")} onChange={(v) => set(p.id, { maxSlopePercent: v })} />
                <PctInput value={val(p, "maxEdgeSlopePercent")} onChange={(v) => set(p.id, { maxEdgeSlopePercent: v })} />
              </div>
            </Field>
            <Field label="m²/h">
              <input
                inputMode="numeric"
                value={val(p, "areaPerHourM2") ?? ""}
                placeholder="?"
                title={p.areaPerHourBasis ?? "keine Herstellerangabe"}
                onChange={(e) => set(p.id, { areaPerHourM2: e.target.value.trim() ? Math.max(1, Math.round(Number(e.target.value) || 0)) || null : null })}
                className="w-16 rounded-lg border border-black/15 px-2 py-1.5 text-right"
              />
            </Field>
            <Field label="Verfügbarkeit">
              <select value={availabilityOf(val(p, "salesMode"))} onChange={(e) => set(p.id, { salesMode: e.target.value as Product["salesMode"] })} className="rounded-lg border border-black/15 px-2 py-1.5">
                {AVAILABILITY.map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Status">
              <button
                onClick={() => set(p.id, { active: !val(p, "active") })}
                aria-pressed={val(p, "active")}
                title={val(p, "active") ? "Modell deaktivieren (wird nicht mehr empfohlen)" : "Modell wieder aktivieren"}
                className={`whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-bold ${val(p, "active") ? "bg-brand/10 text-brand" : "bg-black/10 text-anthracite-light"}`}
              >
                {val(p, "active") ? "● Aktiv" : "○ Deaktiviert"}
              </button>
            </Field>
            <div className="ml-auto">
              {confirmDel === p.id ? (
                <div className="flex items-center gap-2">
                  <button onClick={() => void remove(p)} className="whitespace-nowrap rounded-lg bg-red-600 px-2.5 py-1.5 text-xs font-bold text-white">
                    Ja, löschen
                  </button>
                  <button onClick={() => setConfirmDel(null)} className="text-xs underline">
                    Abbrechen
                  </button>
                </div>
              ) : (
                <button onClick={() => setConfirmDel(p.id)} title="Modell löschen" aria-label={`${p.manufacturer} ${p.model} löschen`} className="rounded-lg border border-black/15 px-2.5 py-1.5 text-xs hover:border-red-600 hover:text-red-700">
                  Löschen
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
      <p className="mt-3 text-xs text-anthracite-light">Priorität: höhere Zahl wird unter den technisch passenden Modellen zuerst empfohlen.</p>
      {removed.length > 0 && (
        <details className="mt-4 rounded-2xl bg-white p-4 text-sm shadow-sm">
          <summary className="cursor-pointer font-semibold">Gelöschte Modelle ({removed.length})</summary>
          <ul className="mt-2 space-y-1">
            {removed.map((r) => (
              <li key={r.id} className="flex items-center justify-between gap-3">
                <span>{r.name}</span>
                <button onClick={() => void restore(r.id)} className="text-brand underline">
                  Wiederherstellen
                </button>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}

function PctInput({ value, onChange }: { value: number | null; onChange: (v: number | null) => void }) {
  const [t, setT] = useState(value == null ? "" : String(value).replace(".", ","));
  useEffect(() => setT(value == null ? "" : String(value).replace(".", ",")), [value]);
  return (
    <input
      inputMode="decimal"
      value={t}
      placeholder="?"
      onChange={(e) => setT(e.target.value)}
      onBlur={() => {
        const n = Number(t.replace(",", "."));
        const v = t.trim() === "" ? null : Number.isFinite(n) ? Math.max(0, Math.min(100, n)) : value;
        if (v !== value) onChange(v);
      }}
      className={`w-14 rounded-lg border px-2 py-1.5 text-right ${value == null ? "border-accent bg-accent/5" : "border-black/15"}`}
    />
  );
}

function EuroInput({ cents, onChange, placeholder }: { cents: number | null; onChange: (c: number | null) => void; placeholder?: string }) {
  const [text, setText] = useState(toEur(cents));
  useEffect(() => setText(toEur(cents)), [cents]);
  return (
    <input
      inputMode="decimal"
      value={text}
      placeholder={placeholder}
      onChange={(e) => setText(e.target.value)}
      onBlur={() => {
        const c = fromEur(text);
        if (c !== cents) onChange(c);
        setText(toEur(c));
      }}
      className="w-28 rounded-lg border border-black/15 px-2 py-1.5 text-right"
    />
  );
}

function NewProductForm({ flash, onDone }: { flash: Flash; onDone: () => void }) {
  const [f, setF] = useState({ manufacturer: "", model: "", area: "", slope: "", price: "", article: "", source: "", nav: { wire: false, rtk: false, vision: false } });
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const navigation = (Object.keys(f.nav) as (keyof typeof f.nav)[]).filter((k) => f.nav[k]);
    if (!navigation.length) return flash(false, "Bitte mindestens eine Navigationsart wählen.");
    try {
      await addCustomProduct({
        manufacturer: f.manufacturer.trim(),
        model: f.model.trim(),
        navigation,
        maxAreaM2: f.area ? Math.round(Number(f.area)) : null,
        maxSlopePercent: f.slope ? Number(f.slope.replace(",", ".")) : null,
        priceCents: fromEur(f.price),
        articleNumber: f.article.trim() || null,
        sourceUrl: f.source.trim() || null,
      });
      flash(true, "Produkt angelegt.");
      onDone();
    } catch (err) {
      flash(false, (err as Error).message);
    }
  }
  const inp = "mt-1 w-full rounded-lg border border-black/15 px-3 py-2";
  return (
    <form onSubmit={submit} className="mb-5 grid gap-3 rounded-2xl bg-white p-4 shadow-sm sm:grid-cols-2 lg:grid-cols-4">
      <label className="text-sm">
        Hersteller
        <input required value={f.manufacturer} onChange={(e) => setF({ ...f, manufacturer: e.target.value })} className={inp} />
      </label>
      <label className="text-sm">
        Modell
        <input required value={f.model} onChange={(e) => setF({ ...f, model: e.target.value })} className={inp} />
      </label>
      <label className="text-sm">
        Max. Fläche m² (Hersteller)
        <input required inputMode="numeric" value={f.area} onChange={(e) => setF({ ...f, area: e.target.value })} className={inp} />
      </label>
      <label className="text-sm">
        Max. Steigung %
        <input required inputMode="decimal" value={f.slope} onChange={(e) => setF({ ...f, slope: e.target.value })} className={inp} />
      </label>
      <label className="text-sm">
        UVP € inkl. MwSt.
        <input inputMode="decimal" value={f.price} onChange={(e) => setF({ ...f, price: e.target.value })} className={inp} placeholder="leer = auf Anfrage" />
      </label>
      <label className="text-sm">
        Artikelnummer
        <input value={f.article} onChange={(e) => setF({ ...f, article: e.target.value })} className={inp} />
      </label>
      <label className="text-sm sm:col-span-2">
        Quelle (Link zur Herstellerseite)
        <input type="url" value={f.source} onChange={(e) => setF({ ...f, source: e.target.value })} className={inp} placeholder="https://…" />
      </label>
      <fieldset className="text-sm sm:col-span-2">
        <legend>Navigation</legend>
        <div className="mt-2 flex flex-wrap gap-4">
          {(Object.keys(NAV_LABEL) as (keyof typeof NAV_LABEL)[]).map((k) => (
            <label key={k} className="flex items-center gap-2">
              <input type="checkbox" checked={f.nav[k]} onChange={(e) => setF({ ...f, nav: { ...f.nav, [k]: e.target.checked } })} />
              {NAV_LABEL[k]}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="flex items-end gap-2 sm:col-span-2 sm:justify-end">
        <button type="button" onClick={onDone} className="rounded-xl px-4 py-2">
          Abbrechen
        </button>
        <button className="rounded-xl bg-brand px-5 py-2 font-bold text-white">Anlegen</button>
      </div>
    </form>
  );
}

// ---------------- Preisregeln ----------------
function SettingsTab({ flash }: { flash: Flash }) {
  const [s, setS] = useState<Settings | null>(null);
  useEffect(() => {
    loadSiteData(true)
      .then((d) => setS(d.settings))
      .catch((e) => flash(false, e.message));
  }, [flash]);
  if (!s) return <p>Lade Einstellungen …</p>;

  async function save(e: React.FormEvent) {
    e.preventDefault();
    try {
      setS(await saveSettings(s!));
      flash(true, "Preisregeln gespeichert.");
    } catch (err) {
      flash(false, (err as Error).message);
    }
  }
  const inst = (s.installation.minutes * s.installation.centsPerMinute) / 100;
  const inp = "mt-1 w-full rounded-lg border border-black/15 px-3 py-2";
  return (
    <form onSubmit={save} className="grid max-w-3xl gap-5">
      <Card title="Installation" hint={`Pauschale für Modelle ohne eigenen Installationspreis: ${inst.toLocaleString("de-AT", { style: "currency", currency: "EUR" })}`}>
        <label className="text-sm">
          Minuten
          <input type="number" min={0} value={s.installation.minutes} onChange={(e) => setS({ ...s, installation: { ...s.installation, minutes: Math.round(Number(e.target.value) || 0) } })} className={inp} />
        </label>
        <label className="text-sm">
          Minutenpreis € inkl. MwSt.
          <EuroField cents={s.installation.centsPerMinute} onChange={(c) => setS({ ...s, installation: { ...s.installation, centsPerMinute: c } })} />
        </label>
      </Card>
      <Card title="Anfahrt" hint="Straßenentfernung vom Geschäft × 2 × Kilometersatz.">
        <label className="text-sm">
          Kilometersatz € inkl. MwSt.
          <EuroField cents={s.travel.ratePerKmCents} onChange={(c) => setS({ ...s, travel: { ...s.travel, ratePerKmCents: c } })} />
        </label>
        <label className="text-sm">
          Mindestbetrag €
          <EuroField cents={s.travel.minimumCents} onChange={(c) => setS({ ...s, travel: { ...s.travel, minimumCents: c } })} />
        </label>
        <label className="text-sm">
          Einsatzgebiet max. km (einfach, leer = unbegrenzt)
          <input
            inputMode="numeric"
            value={s.travel.maxOneWayKm ?? ""}
            onChange={(e) => setS({ ...s, travel: { ...s.travel, maxOneWayKm: e.target.value.trim() ? Math.max(0, Number(e.target.value) || 0) : null } })}
            className={inp}
          />
        </label>
        <label className="text-sm">
          Rundung
          <select value={s.travel.rounding} onChange={(e) => setS({ ...s, travel: { ...s.travel, rounding: e.target.value as Settings["travel"]["rounding"] } })} className={inp}>
            <option value="cent">auf Cent</option>
            <option value="10cent">auf 10 Cent</option>
            <option value="50cent">auf 50 Cent</option>
            <option value="euro">auf ganze Euro</option>
          </select>
        </label>
        <label className="flex items-center gap-2 text-sm sm:col-span-2">
          <input type="checkbox" checked={s.travel.freeTravel} onChange={(e) => setS({ ...s, travel: { ...s.travel, freeTravel: e.target.checked } })} />
          Aktion: Anfahrt kostenlos
        </label>
      </Card>
      <Card title="Empfehlung" hint="Aufschlag auf die eingezeichnete Mähfläche, damit der Roboter nicht am Limit läuft. Je Marke anpassbar, z. B. wenn die Herstellerangaben einer Marke knapp oder großzügig sind. Leer = allgemeine Reserve.">
        <label className="text-sm">
          Allgemeine Reserve % (mind. 25)
          <input type="number" min={25} max={100} value={s.reserveBasePercent} onChange={(e) => setS({ ...s, reserveBasePercent: Math.max(25, Math.round(Number(e.target.value) || 25)) })} className={inp} />
        </label>
        {MANUFACTURERS.map((m) => (
          <label key={m} className="text-sm">
            Reserve {m} %
            <input
              type="number"
              min={0}
              max={100}
              placeholder={String(s.reserveBasePercent)}
              value={s.reserveByBrand?.[m] ?? ""}
              onChange={(e) => {
                const next = { ...(s.reserveByBrand ?? {}) };
                if (e.target.value.trim() === "") delete next[m];
                else next[m] = Math.max(0, Math.min(100, Math.round(Number(e.target.value) || 0)));
                setS({ ...s, reserveByBrand: next });
              }}
              className={inp}
            />
          </label>
        ))}
      </Card>
      <div>
        <button className="rounded-xl bg-accent px-6 py-3 font-bold text-white">Speichern</button>
      </div>
    </form>
  );
}

function EuroField({ cents, onChange }: { cents: number; onChange: (c: number) => void }) {
  const [t, setT] = useState(toEur(cents));
  useEffect(() => setT(toEur(cents)), [cents]);
  return (
    <input
      inputMode="decimal"
      value={t}
      onChange={(e) => setT(e.target.value)}
      onBlur={() => onChange(fromEur(t) ?? 0)}
      className="mt-1 w-full rounded-lg border border-black/15 px-3 py-2"
    />
  );
}

function Card({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <fieldset className="rounded-2xl bg-white p-5 shadow-sm">
      <legend className="sr-only">{title}</legend>
      <h3 className="text-lg font-bold">{title}</h3>
      {hint && <p className="mt-1 text-sm text-anthracite-light">{hint}</p>}
      <div className="mt-4 grid gap-4 sm:grid-cols-2">{children}</div>
    </fieldset>
  );
}

// ---------------- Impressum ----------------
function LegalTab({ flash }: { flash: Flash }) {
  const [l, setL] = useState<LegalInfo | null>(null);
  useEffect(() => {
    loadSiteData(true)
      .then((d) => setL(d.settings.legal ?? {}))
      .catch((e) => flash(false, e.message));
  }, [flash]);
  if (!l) return <p>Lade Impressum …</p>;
  const missing = LEGAL_FIELDS.filter((f) => !l[f.key]?.trim()).length;
  async function save(e: React.FormEvent) {
    e.preventDefault();
    try {
      await saveLegal(Object.fromEntries(LEGAL_FIELDS.map((f) => [f.key, l![f.key] ?? ""])));
      flash(true, "Impressum gespeichert.");
    } catch (err) {
      flash(false, (err as Error).message);
    }
  }
  return (
    <form onSubmit={save} className="grid max-w-3xl gap-5">
      <Card
        title="Impressum"
        hint={`Firmenname, Adresse und E-Mail stehen fix im Impressum. Diese Angaben ergänzen es. Leere Felder erscheinen auf der Impressum-Seite rot als „bitte ergänzen“${missing ? ` – derzeit fehlen ${missing}` : ""}. Bitte die Texte rechtlich prüfen lassen.`}
      >
        {LEGAL_FIELDS.map((f) => (
          <label key={f.key} className="text-sm">
            {f.label}
            <input
              value={l[f.key] ?? ""}
              placeholder={f.hint}
              maxLength={300}
              onChange={(e) => setL({ ...l, [f.key]: e.target.value })}
              className={`mt-1 w-full rounded-lg border px-3 py-2 ${l[f.key]?.trim() ? "border-black/15" : "border-orange-400 bg-orange-50"}`}
            />
          </label>
        ))}
      </Card>
      <div className="flex flex-wrap items-center gap-4">
        <button className="rounded-xl bg-accent px-6 py-3 font-bold text-white">Speichern</button>
        <a href="/impressum" target="_blank" className="text-sm underline">
          Impressum ansehen
        </a>
      </div>
    </form>
  );
}

// ---------------- Import / Export ----------------
type Change = { id: string; name: string; diff: Record<string, unknown> };
const FIELD_LABEL: Record<string, string> = { priceCents: "UVP", installationCents: "Installation", articleNumber: "Artikelnr.", active: "aktiv", salesMode: "Verkauf", salesPriority: "Priorität", areaPerHourM2: "Mähleistung m²/h", maxSlopePercent: "Steigung %", maxEdgeSlopePercent: "Steigung Rand %" };
const showVal = (k: string, v: unknown) =>
  k.endsWith("Cents") ? (v == null ? "leer" : (Number(v) / 100).toLocaleString("de-AT", { style: "currency", currency: "EUR" })) : typeof v === "boolean" ? (v ? "ja" : "nein") : String(v ?? "leer");

function ImportTab({ flash }: { flash: Flash }) {
  const [preview, setPreview] = useState<{ changes: Change[]; errors: string[]; file: string } | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = ""; // dieselbe Datei kann erneut gewählt werden
    if (!f) return;
    setDone(null);
    try {
      await check(await readCsvFile(f), f.name);
    } catch (er) {
      flash(false, `Datei konnte nicht gelesen werden: ${(er as Error).message}`);
    }
  }

  async function check(text: string, file: string) {
    const { products } = await loadSiteData(true);
    const { patches, errors } = parseCsv(text, new Set(products.map((p) => p.id)));
    const byId = new Map(products.map((p) => [p.id, p]));
    const changes = patches
      .map(({ id, ...fields }) => {
        const cur = byId.get(id)!;
        const diff = Object.fromEntries(Object.entries(fields).filter(([k, v]) => (cur as unknown as Record<string, unknown>)[k] !== v));
        return { id, name: `${cur.manufacturer} ${cur.model}`, diff };
      })
      .filter((c) => Object.keys(c.diff).length);
    setPreview({ changes, errors, file });
  }
  async function apply() {
    if (!preview) return;
    setBusy(true);
    try {
      await saveProductPatches(preview.changes.map((c) => ({ id: c.id, ...c.diff })));
      setDone(`${preview.changes.length} Produkt(e) aus „${preview.file}“ übernommen und gespeichert.`);
      flash(true, `${preview.changes.length} Produkt(e) aktualisiert.`);
      setPreview(null);
    } catch (e) {
      flash(false, `Speichern fehlgeschlagen: ${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="grid max-w-3xl gap-5">
      <div className="rounded-2xl bg-white p-5 shadow-sm">
        <h3 className="text-lg font-bold">1. Preisliste herunterladen</h3>
        <p className="mt-1 text-sm text-anthracite-light">Die CSV-Datei öffnet sich in Excel. Preise, Artikelnummern, aktiv (ja/nein), Verkauf und Priorität ändern, Spalte „id“ nicht verändern.</p>
        <button
          onClick={async () => downloadText(`roth-maehroboter-preise-${new Date().toISOString().slice(0, 10)}.csv`, toCsv((await loadSiteData(true)).products))}
          className="mt-4 inline-block rounded-xl bg-brand px-5 py-2.5 font-bold text-white"
        >
          Preisliste (CSV) herunterladen
        </button>
      </div>
      <div className="rounded-2xl bg-white p-5 shadow-sm">
        <h3 className="text-lg font-bold">2. Geänderte Datei hochladen</h3>
        <p className="mt-1 text-sm text-anthracite-light">In Excel einfach speichern (Format CSV beibehalten). Vor dem Übernehmen sehen Sie jede Änderung.</p>
        <label className="mt-4 inline-block cursor-pointer rounded-xl bg-brand px-5 py-2.5 font-bold text-white">
          CSV-Datei auswählen
          <input type="file" accept=".csv,text/csv,application/vnd.ms-excel" className="sr-only" onChange={(e) => void onFile(e)} />
        </label>
        {done && <p className="mt-4 rounded-xl bg-lawn-light p-3 text-sm font-medium">✓ {done}</p>}
        {preview && (
          <div className="mt-4">
            <p className="mb-2 text-sm text-anthracite-light">Datei: {preview.file}</p>
            {preview.errors.length > 0 && (
              <ul className="mb-3 list-disc rounded-xl bg-yellow-50 p-3 pl-7 text-sm">
                {preview.errors.map((er, i) => (
                  <li key={i}>{er}</li>
                ))}
              </ul>
            )}
            {preview.changes.length === 0 ? (
              <p className="text-sm">Keine Änderungen gefunden.</p>
            ) : (
              <>
                <ul className="divide-y divide-black/5 rounded-xl border border-black/10 text-sm">
                  {preview.changes.map((c) => (
                    <li key={c.id} className="p-3">
                      <b>{c.name}</b>:{" "}
                      {Object.entries(c.diff)
                        .map(([k, v]) => `${FIELD_LABEL[k] ?? k} → ${showVal(k, v)}`)
                        .join(", ")}
                    </li>
                  ))}
                </ul>
                <button onClick={() => void apply()} disabled={busy} className="mt-4 rounded-xl bg-accent px-5 py-2.5 font-bold text-white disabled:opacity-50">
                  {busy ? "Wird gespeichert …" : `${preview.changes.length} Änderung(en) übernehmen`}
                </button>
              </>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

// ---------------- Logo ----------------
function LogoTab({ flash }: { flash: Flash }) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    loadSiteData(true).then((d) => setSrc(d.settings.logo ?? DEFAULT_LOGO));
  }, []);
  async function upload(file: File) {
    try {
      setSrc(await uploadImage("logo", file));
      flash(true, "Logo gespeichert. Es erscheint sofort im Planer und im PDF.");
    } catch (e) {
      flash(false, (e as Error).message);
    }
  }
  return (
    <section className="max-w-xl rounded-2xl bg-white p-5 shadow-sm">
      <h3 className="text-lg font-bold">Logo</h3>
      <p className="mt-1 text-sm text-anthracite-light">Erscheint im Planer, auf der Startseite und im PDF. PNG, JPG oder WebP, höchstens 5 MB. Am besten PNG mit transparentem Hintergrund.</p>
      <div className="mt-4 flex h-36 items-center justify-center overflow-hidden rounded-xl bg-surface p-4">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {src && <img src={src} alt="Aktuelles Logo" className="block h-full w-full object-contain" />}
      </div>
      <label className="mt-4 inline-block cursor-pointer rounded-xl bg-brand px-5 py-2.5 font-bold text-white">
        Neues Logo hochladen
        <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
      </label>
    </section>
  );
}
