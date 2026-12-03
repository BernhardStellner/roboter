import { loadSiteData } from "@/lib/site-data";
import type { Navigation, Product } from "@/lib/products/types";
import type { AdminSettings, ProductData, ProductOverride } from "./types";

/** Aufruf der PHP-Admin-Schnittstelle (/admin-api/) auf dem Webspace */
export async function adminCall<T = { ok: true }>(action: string, body?: unknown): Promise<T> {
  const init: RequestInit = { method: body === undefined ? "GET" : "POST", headers: { "X-Roth-Admin": "1" }, credentials: "same-origin" };
  if (body instanceof FormData) init.body = body;
  else if (body !== undefined) {
    init.body = JSON.stringify(body);
    (init.headers as Record<string, string>)["Content-Type"] = "application/json";
  }
  let r: Response;
  try {
    r = await fetch(`/admin-api/?action=${encodeURIComponent(action)}`, init);
  } catch {
    throw new Error("Server nicht erreichbar.");
  }
  const d = await r.json().catch(() => ({}));
  if (r.status === 401 && action !== "login") location.reload();
  if (!r.ok) throw new Error(d.error ?? `Fehler ${r.status}`);
  return d as T;
}

export type Patch = { id: string } & ProductOverride;

/** Änderungen an Produkten übernehmen und speichern; liefert die neue Produktliste */
export async function saveProductPatches(patches: Patch[]): Promise<Product[]> {
  const { productData } = await loadSiteData(true);
  const overrides = { ...productData.overrides };
  for (const { id, ...fields } of patches) overrides[id] = { ...overrides[id], ...fields };
  await adminCall("products", { overrides, custom: productData.custom } satisfies ProductData);
  return (await loadSiteData(true)).products;
}

const slug = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

export interface NewProductInput {
  manufacturer: string;
  model: string;
  navigation: Navigation[];
  maxAreaM2: number | null;
  maxSlopePercent: number | null;
  priceCents: number | null;
  articleNumber: string | null;
  sourceUrl: string | null;
}

/** Modell löschen: selbst angelegte werden entfernt, Modelle aus den Startdaten ausgeblendet */
export async function deleteProduct(id: string): Promise<void> {
  const { productData } = await loadSiteData(true);
  const custom = productData.custom.filter((p) => p.id !== id);
  const overrides = { ...productData.overrides };
  if (custom.length === productData.custom.length) overrides[id] = { ...overrides[id], deleted: true };
  else delete overrides[id];
  await adminCall("products", { overrides, custom } satisfies ProductData);
}

export async function restoreProduct(id: string): Promise<void> {
  const { productData } = await loadSiteData(true);
  const overrides = { ...productData.overrides };
  if (overrides[id]) {
    const { deleted: _d, ...rest } = overrides[id]; // eslint-disable-line @typescript-eslint/no-unused-vars
    overrides[id] = rest;
  }
  await adminCall("products", { overrides, custom: productData.custom } satisfies ProductData);
}

export async function addCustomProduct(d: NewProductInput): Promise<void> {
  const { productData, products } = await loadSiteData(true);
  const id = slug(`${d.manufacturer} ${d.model}`);
  if (!id) throw new Error("Bitte Hersteller und Modell angeben.");
  if (products.some((p) => p.id === id)) throw new Error("Dieses Modell gibt es schon.");
  const p: Product = {
    id,
    manufacturer: d.manufacturer,
    model: d.model,
    articleNumber: d.articleNumber,
    navigation: d.navigation,
    maxAreaM2: d.maxAreaM2,
    maxSlopePercent: d.maxSlopePercent,
    maxEdgeSlopePercent: null,
    cutWidthCm: null,
    cutHeightMm: null,
    noiseDb: null,
    multiZone: null,
    obstacleDetection: null,
    needsReferenceStation: null,
    sources: d.sourceUrl ? [{ url: d.sourceUrl, retrievedAt: new Date().toISOString().slice(0, 10), market: "AT", note: "im Admin erfasst" }] : [],
    status: "verified",
    active: true,
    salesPriority: 50,
    salesMode: "normal",
    priceCents: d.priceCents,
    installationCents: null,
    areaPerHourM2: null,
    areaPerHourBasis: null,
  };
  await adminCall("products", { overrides: productData.overrides, custom: [...productData.custom, p] } satisfies ProductData);
}

export async function saveSettings(s: AdminSettings): Promise<AdminSettings> {
  return adminCall<AdminSettings>("settings", s);
}

export async function saveLegal(l: Record<string, string>): Promise<void> {
  await adminCall("legal", l);
  await loadSiteData(true);
}

export async function uploadImage(kind: "logo" | "product", file: File, id?: string): Promise<string> {
  const fd = new FormData();
  fd.set("kind", kind);
  if (id) fd.set("id", id);
  fd.set("file", file);
  const r = await adminCall<{ src: string }>("upload", fd);
  await loadSiteData(true);
  return r.src;
}

/** Datei im Browser speichern (z. B. CSV-Export) */
export function downloadText(name: string, text: string, type = "text/csv;charset=utf-8") {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
