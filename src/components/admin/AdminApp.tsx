"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { Product } from "@/lib/products/types";

type Settings = {
  installation: { minutes: number; centsPerMinute: number };
  travel: { ratePerKmCents: number; minimumCents: number; maxOneWayKm: number | null; rounding: "cent" | "10cent" | "50cent" | "euro"; kmRounding: "none" | "ceil_0_1" | "ceil_1"; freeTravel: boolean };
  reserveBasePercent: number;
};
type Row = Pick<Product, "id" | "active" | "salesPriority" | "salesMode" | "priceCents" | "installationCents" | "articleNumber" | "areaPerHourM2" | "maxSlopePercent" | "maxEdgeSlopePercent">;
type Tab = "produkte" | "preise" | "logo" | "import";

const MODES: [Product["salesMode"], string][] = [
  ["normal", "normal"],
  ["preferred", "bevorzugt"],
  ["clearance", "Abverkauf"],
  ["do_not_recommend", "nicht empfehlen"],
  ["unavailable", "nicht lieferbar"],
];
const NAV_LABEL = { wire: "Kabel", rtk: "Satellit (RTK)", vision: "Kamera" } as const;

const toEur = (c: number | null) => (c == null ? "" : (c / 100).toFixed(2).replace(".", ","));
const fromEur = (s: string): number | null => {
  const t = s.trim().replace(/\./g, "").replace(",", ".");
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : null;
};

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const r = await fetch(url, init);
  const d = await r.json().catch(() => ({}));
  if (r.status === 401) location.reload();
  if (!r.ok) throw new Error(d.error ?? `Fehler ${r.status}`);
  return d as T;
}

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
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/logo" alt="ROTH powered by LET'S DOIT" className="h-9 w-auto" />
          <h1 className="font-bold">Admin</h1>
          <nav className="order-last flex w-full gap-1 overflow-x-auto md:order-none md:ml-6 md:w-auto">
            {(
              [
                ["produkte", "Produkte"],
                ["preise", "Preisregeln"],
                ["import", "Import / Export"],
                ["logo", "Logo"],
              ] as [Tab, string][]
            ).map(([k, l]) => (
              <button key={k} onClick={() => setTab(k)} className={`whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium ${tab === k ? "bg-brand text-white" : "hover:bg-black/5"}`}>
                {l}
              </button>
            ))}
          </nav>
          <a href="/planer" className="ml-auto text-sm underline">
            Zum Planer
          </a>
          <button
            onClick={async () => {
              await fetch("/api/admin/logout", { method: "POST" });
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

  const load = useCallback(() => api<{ products: Product[] }>("/api/admin/products").then((d) => setProducts(d.products)), []);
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
      const d = await api<{ products: Product[] }>("/api/admin/products", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(Object.entries(edits).map(([id, e]) => ({ id, ...e }))),
      });
      setProducts(d.products);
      setEdits({});
      flash(true, `${dirty} Produkt(e) gespeichert.`);
    } catch (e) {
      flash(false, (e as Error).message);
    }
  }

  async function upload(id: string, file: File) {
    const fd = new FormData();
    fd.set("kind", "product");
    fd.set("id", id);
    fd.set("file", file);
    try {
      await api("/api/admin/upload", { method: "POST", body: fd });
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
      <p className="mb-3 text-sm text-anthracite-light">
        Preise in Euro inkl. MwSt. Installation leer = Pauschale aus „Preisregeln“. m²/h = Flächenleistung inkl. Ladepausen für die theoretische Mähzeit (Maus über das Feld zeigt die Herleitung). Inaktive oder „nicht lieferbar“ markierte Modelle werden nicht empfohlen.
      </p>
      <div className="overflow-x-auto rounded-2xl bg-white shadow-sm">
        <table className="w-full min-w-[1100px] text-sm">
          <thead className="bg-black/[0.03] text-left text-xs text-anthracite-light">
            <tr>
              <th className="p-3">Foto</th>
              <th className="p-3">Modell</th>
              <th className="p-3">Artikelnr.</th>
              <th className="p-3">UVP €</th>
              <th className="p-3">Installation €</th>
              <th className="p-3" title="Maximale Steigung laut Hersteller: Fläche / Rand">Steigung % (Rand)</th>
              <th className="p-3" title="Flächenleistung inkl. Ladepausen, für die theoretische Mähzeit">m²/h</th>
              <th className="p-3">Aktiv</th>
              <th className="p-3">Verkauf</th>
              <th className="p-3">Priorität</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((p) => (
              <tr key={p.id} className={`border-t border-black/5 ${edits[p.id] ? "bg-accent/5" : ""}`}>
                <td className="p-2">
                  <label className="group relative block h-14 w-16 cursor-pointer overflow-hidden rounded-lg bg-surface" title="Foto hochladen">
                    {p.image ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={`${p.image.src}${p.image.src.includes("?") ? "&" : "?"}r=${imgV}`} alt="" className="h-full w-full object-contain" />
                    ) : (
                      <span className="grid h-full place-items-center text-[10px] text-anthracite-light">kein Foto</span>
                    )}
                    <span className="absolute inset-0 hidden place-items-center bg-black/50 text-[10px] font-bold text-white group-hover:grid">ändern</span>
                    <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={(e) => e.target.files?.[0] && upload(p.id, e.target.files[0])} />
                  </label>
                </td>
                <td className="p-3">
                  <div className="font-semibold">
                    {p.manufacturer} {p.model}
                  </div>
                  <div className="text-xs text-anthracite-light">
                    {p.maxAreaM2 != null ? `${p.maxAreaM2.toLocaleString("de-AT")} m²` : "Fläche ?"} · {p.navigation.map((n) => NAV_LABEL[n]).join(", ")}
                    {p.custom && " · selbst angelegt"}
                  </div>
                </td>
                <td className="p-2">
                  <input value={val(p, "articleNumber") ?? ""} onChange={(e) => set(p.id, { articleNumber: e.target.value || null })} className="w-32 rounded-lg border border-black/15 px-2 py-1.5" />
                </td>
                <td className="p-2">
                  <EuroInput cents={val(p, "priceCents")} onChange={(c) => set(p.id, { priceCents: c })} placeholder="auf Anfrage" />
                </td>
                <td className="p-2">
                  <EuroInput cents={val(p, "installationCents")} onChange={(c) => set(p.id, { installationCents: c })} placeholder="Pauschale" />
                </td>
                <td className="p-2">
                  <div className="flex gap-1">
                    <PctInput value={val(p, "maxSlopePercent")} onChange={(v) => set(p.id, { maxSlopePercent: v })} />
                    <PctInput value={val(p, "maxEdgeSlopePercent")} onChange={(v) => set(p.id, { maxEdgeSlopePercent: v })} />
                  </div>
                </td>
                <td className="p-2">
                  <input
                    inputMode="numeric"
                    value={val(p, "areaPerHourM2") ?? ""}
                    placeholder="?"
                    title={p.areaPerHourBasis ?? "keine Herstellerangabe"}
                    onChange={(e) => set(p.id, { areaPerHourM2: e.target.value.trim() ? Math.max(1, Math.round(Number(e.target.value) || 0)) || null : null })}
                    className="w-16 rounded-lg border border-black/15 px-2 py-1.5 text-right"
                  />
                </td>
                <td className="p-2 text-center">
                  <input type="checkbox" checked={val(p, "active")} onChange={(e) => set(p.id, { active: e.target.checked })} className="h-5 w-5 accent-[var(--color-brand)]" />
                </td>
                <td className="p-2">
                  <select value={val(p, "salesMode")} onChange={(e) => set(p.id, { salesMode: e.target.value as Product["salesMode"] })} className="rounded-lg border border-black/15 px-2 py-1.5">
                    {MODES.map(([v, l]) => (
                      <option key={v} value={v}>
                        {l}
                      </option>
                    ))}
                  </select>
                </td>
                <td className="p-2">
                  <input
                    type="number"
                    min={0}
                    max={1000}
                    value={val(p, "salesPriority")}
                    onChange={(e) => set(p.id, { salesPriority: Math.max(0, Math.min(1000, Math.round(Number(e.target.value) || 0))) })}
                    className="w-20 rounded-lg border border-black/15 px-2 py-1.5"
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-xs text-anthracite-light">Priorität: höhere Zahl wird unter den technisch passenden Modellen zuerst empfohlen.</p>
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
      await api("/api/admin/products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          manufacturer: f.manufacturer.trim(),
          model: f.model.trim(),
          navigation,
          maxAreaM2: f.area ? Math.round(Number(f.area)) : null,
          maxSlopePercent: f.slope ? Number(f.slope.replace(",", ".")) : null,
          priceCents: fromEur(f.price),
          articleNumber: f.article.trim() || null,
          sourceUrl: f.source.trim() || null,
        }),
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
    api<Settings>("/api/admin/settings")
      .then(setS)
      .catch((e) => flash(false, e.message));
  }, [flash]);
  if (!s) return <p>Lade Einstellungen …</p>;

  async function save(e: React.FormEvent) {
    e.preventDefault();
    try {
      setS(await api<Settings>("/api/admin/settings", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(s) }));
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
      <Card title="Empfehlung" hint="Aufschlag auf die eingezeichnete Mähfläche, damit der Roboter nicht am Limit läuft. Mindestens 25 %.">
        <label className="text-sm">
          Reserve %
          <input type="number" min={25} max={100} value={s.reserveBasePercent} onChange={(e) => setS({ ...s, reserveBasePercent: Math.max(25, Math.round(Number(e.target.value) || 25)) })} className={inp} />
        </label>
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

// ---------------- Import / Export ----------------
type Change = { id: string; name: string; diff: Record<string, unknown> };
const FIELD_LABEL: Record<string, string> = { priceCents: "UVP", installationCents: "Installation", articleNumber: "Artikelnr.", active: "aktiv", salesMode: "Verkauf", salesPriority: "Priorität", areaPerHourM2: "Mähleistung m²/h", maxSlopePercent: "Steigung %", maxEdgeSlopePercent: "Steigung Rand %" };
const showVal = (k: string, v: unknown) =>
  k.endsWith("Cents") ? (v == null ? "leer" : (Number(v) / 100).toLocaleString("de-AT", { style: "currency", currency: "EUR" })) : typeof v === "boolean" ? (v ? "ja" : "nein") : String(v ?? "leer");

function ImportTab({ flash }: { flash: Flash }) {
  const [csv, setCsv] = useState<string | null>(null);
  const [preview, setPreview] = useState<{ changes: Change[]; errors: string[] } | null>(null);

  async function check(text: string) {
    setCsv(text);
    try {
      setPreview(await api("/api/admin/import?dryRun=1", { method: "POST", headers: { "Content-Type": "text/csv" }, body: text }));
    } catch (e) {
      flash(false, (e as Error).message);
    }
  }
  async function apply() {
    if (!csv) return;
    try {
      const d = await api<{ changes: Change[] }>("/api/admin/import", { method: "POST", headers: { "Content-Type": "text/csv" }, body: csv });
      flash(true, `${d.changes.length} Produkt(e) aktualisiert.`);
      setPreview(null);
      setCsv(null);
    } catch (e) {
      flash(false, (e as Error).message);
    }
  }
  return (
    <section className="grid max-w-3xl gap-5">
      <div className="rounded-2xl bg-white p-5 shadow-sm">
        <h3 className="text-lg font-bold">1. Preisliste herunterladen</h3>
        <p className="mt-1 text-sm text-anthracite-light">Die CSV-Datei öffnet sich in Excel. Preise, Artikelnummern, aktiv (ja/nein), Verkauf und Priorität ändern, Spalte „id“ nicht verändern.</p>
        <a href="/api/admin/export" className="mt-4 inline-block rounded-xl bg-brand px-5 py-2.5 font-bold text-white">
          Preisliste (CSV) herunterladen
        </a>
      </div>
      <div className="rounded-2xl bg-white p-5 shadow-sm">
        <h3 className="text-lg font-bold">2. Geänderte Datei hochladen</h3>
        <p className="mt-1 text-sm text-anthracite-light">In Excel „Speichern unter → CSV UTF-8“. Vor dem Übernehmen sehen Sie jede Änderung.</p>
        <input type="file" accept=".csv,text/csv" className="mt-4 block text-sm" onChange={async (e) => e.target.files?.[0] && check(await e.target.files[0].text())} />
        {preview && (
          <div className="mt-4">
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
                <button onClick={apply} className="mt-4 rounded-xl bg-accent px-5 py-2.5 font-bold text-white">
                  {preview.changes.length} Änderung(en) übernehmen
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
  const [v, setV] = useState(0);
  async function upload(file: File) {
    const fd = new FormData();
    fd.set("kind", "logo");
    fd.set("file", file);
    try {
      await api("/api/admin/upload", { method: "POST", body: fd });
      setV((x) => x + 1);
      flash(true, "Logo gespeichert. Es erscheint sofort im Planer und im PDF.");
    } catch (e) {
      flash(false, (e as Error).message);
    }
  }
  return (
    <section className="max-w-xl rounded-2xl bg-white p-5 shadow-sm">
      <h3 className="text-lg font-bold">Logo</h3>
      <p className="mt-1 text-sm text-anthracite-light">Erscheint im Planer, auf der Startseite und im PDF. PNG, JPG, WebP oder SVG, höchstens 5 MB.</p>
      <div className="mt-4 grid h-32 place-items-center rounded-xl bg-surface p-4">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`/brand/logo?v=${v}`} alt="Aktuelles Logo" className="max-h-full w-auto" />
      </div>
      <label className="mt-4 inline-block cursor-pointer rounded-xl bg-brand px-5 py-2.5 font-bold text-white">
        Neues Logo hochladen
        <input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" className="sr-only" onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
      </label>
    </section>
  );
}
