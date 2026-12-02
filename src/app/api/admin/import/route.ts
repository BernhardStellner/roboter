import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin/auth";
import { parseCsv } from "@/lib/admin/csv";
import { writeError } from "@/lib/admin/http";
import { getOverrides, saveOverrides } from "@/lib/admin/store";
import { listProducts } from "@/lib/products/repository";
import { NO_STORE } from "@/lib/server/api";

export const runtime = "nodejs";

/** CSV-Import für Preise und Verfügbarkeit; dryRun=1 zeigt nur, was sich ändern würde */
export async function POST(req: Request) {
  const deny = await requireAdmin(req);
  if (deny) return deny;
  const text = await req.text();
  if (text.length > 1_000_000) return NextResponse.json({ error: "Die Datei ist zu groß." }, { status: 400 });
  const products = await listProducts();
  const { patches, errors } = parseCsv(text, new Set(products.map((p) => p.id)));
  const byId = new Map(products.map((p) => [p.id, p]));
  const changes = patches
    .map((p) => {
      const cur = byId.get(p.id)!;
      const diff = Object.entries(p).filter(([k, v]) => k !== "id" && (cur as unknown as Record<string, unknown>)[k] !== v);
      return { id: p.id, name: `${cur.manufacturer} ${cur.model}`, diff: Object.fromEntries(diff) };
    })
    .filter((c) => Object.keys(c.diff).length);
  if (new URL(req.url).searchParams.get("dryRun") === "1") return NextResponse.json({ changes, errors }, { headers: NO_STORE });
  const overrides = await getOverrides();
  for (const c of changes) overrides[c.id] = { ...overrides[c.id], ...c.diff };
  try {
    await saveOverrides(overrides);
  } catch (e) {
    return writeError(e);
  }
  return NextResponse.json({ ok: true, changes, errors }, { headers: NO_STORE });
}
