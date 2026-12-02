import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/admin/auth";
import { writeError } from "@/lib/admin/http";
import { getCustomProducts, getOverrides, saveCustomProducts, saveOverrides } from "@/lib/admin/store";
import { listProducts } from "@/lib/products/repository";
import type { Product } from "@/lib/products/types";
import { NO_STORE } from "@/lib/server/api";

export const runtime = "nodejs";

const SalesMode = z.enum(["normal", "preferred", "clearance", "do_not_recommend", "unavailable"]);
const cents = z.number().int().min(0).max(100_000_000).nullable();

/** Änderung eines Produkts (Startdaten: nur Verkaufsfelder; eigene Produkte: alles) */
const Patch = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  active: z.boolean().optional(),
  salesPriority: z.number().int().min(0).max(1000).optional(),
  salesMode: SalesMode.optional(),
  priceCents: cents.optional(),
  installationCents: cents.optional(),
  articleNumber: z.string().max(60).nullable().optional(),
  imageCredit: z.string().max(80).nullable().optional(),
  areaPerHourM2: z.number().int().min(1).max(5000).nullable().optional(),
  maxSlopePercent: z.number().min(0).max(100).nullable().optional(),
  maxEdgeSlopePercent: z.number().min(0).max(100).nullable().optional(),
});

const Navigation = z.enum(["wire", "rtk", "vision"]);
const NewProduct = z.object({
  manufacturer: z.string().min(1).max(60),
  model: z.string().min(1).max(80),
  navigation: z.array(Navigation).min(1),
  maxAreaM2: z.number().int().min(1).max(100_000).nullable(),
  maxSlopePercent: z.number().min(0).max(100).nullable(),
  maxEdgeSlopePercent: z.number().min(0).max(100).nullable().default(null),
  multiZone: z.boolean().nullable().default(null),
  obstacleDetection: z.enum(["camera", "radar", "ultrasonic", "none"]).nullable().default(null),
  needsReferenceStation: z.boolean().nullable().default(null),
  sourceUrl: z.string().url().max(500).nullable().default(null),
  priceCents: cents.default(null),
  articleNumber: z.string().max(60).nullable().default(null),
});

const slug = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

export async function GET() {
  const deny = await requireAdmin();
  if (deny) return deny;
  const [products, overrides] = await Promise.all([listProducts(), getOverrides()]);
  return NextResponse.json({ products, overrides }, { headers: NO_STORE });
}

export async function PUT(req: Request) {
  const deny = await requireAdmin(req);
  if (deny) return deny;
  const parsed = z.array(Patch).max(500).safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Ungültige Werte", issues: parsed.error.issues }, { status: 400 });
  const known = new Set((await listProducts()).map((p) => p.id));
  const overrides = await getOverrides();
  for (const { id, ...fields } of parsed.data) {
    if (!known.has(id)) continue;
    overrides[id] = { ...overrides[id], ...fields };
  }
  try {
    await saveOverrides(overrides);
  } catch (e) {
    return writeError(e);
  }
  return NextResponse.json({ ok: true, products: await listProducts() }, { headers: NO_STORE });
}

export async function POST(req: Request) {
  const deny = await requireAdmin(req);
  if (deny) return deny;
  const parsed = NewProduct.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Ungültige Werte", issues: parsed.error.issues }, { status: 400 });
  const d = parsed.data;
  const id = slug(`${d.manufacturer} ${d.model}`);
  if ((await listProducts()).some((p) => p.id === id)) return NextResponse.json({ error: "Dieses Modell gibt es schon." }, { status: 409 });
  const p: Product = {
    id,
    manufacturer: d.manufacturer,
    model: d.model,
    articleNumber: d.articleNumber,
    navigation: d.navigation,
    maxAreaM2: d.maxAreaM2,
    maxSlopePercent: d.maxSlopePercent,
    maxEdgeSlopePercent: d.maxEdgeSlopePercent,
    cutWidthCm: null,
    cutHeightMm: null,
    noiseDb: null,
    multiZone: d.multiZone,
    obstacleDetection: d.obstacleDetection,
    needsReferenceStation: d.needsReferenceStation,
    sources: d.sourceUrl ? [{ url: d.sourceUrl, retrievedAt: new Date().toISOString().slice(0, 10), market: "AT", note: "im Admin erfasst" }] : [],
    status: "verified",
    active: true,
    salesPriority: 50,
    salesMode: "normal",
    priceCents: d.priceCents,
    installationCents: null,
  };
  try {
    await saveCustomProducts([...(await getCustomProducts()), p]);
  } catch (e) {
    return writeError(e);
  }
  return NextResponse.json({ ok: true, id }, { headers: NO_STORE });
}

/** nur im Admin angelegte Produkte können gelöscht werden; Startdaten werden deaktiviert */
export async function DELETE(req: Request) {
  const deny = await requireAdmin(req);
  if (deny) return deny;
  const id = new URL(req.url).searchParams.get("id");
  const custom = await getCustomProducts();
  if (!id || !custom.some((p) => p.id === id)) return NextResponse.json({ error: "Nur selbst angelegte Produkte können gelöscht werden." }, { status: 400 });
  try {
    await saveCustomProducts(custom.filter((p) => p.id !== id));
  } catch (e) {
    return writeError(e);
  }
  return NextResponse.json({ ok: true }, { headers: NO_STORE });
}
