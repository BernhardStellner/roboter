import { NextResponse } from "next/server";
import { getSettings } from "@/lib/admin/store";
import { listProducts } from "@/lib/products/repository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Aktive Produkte und öffentliche Preisregeln für die Empfehlung (Stammdaten, keine Kundendaten) */
export async function GET() {
  const [all, settings] = await Promise.all([listProducts(), getSettings()]);
  const products = all.filter((p) => p.active && p.salesMode !== "unavailable");
  return NextResponse.json(
    { products, settings: { installation: settings.installation, reserveBasePercent: settings.reserveBasePercent } },
    { headers: { "Cache-Control": "public, max-age=60" } },
  );
}
