import { NextResponse } from "next/server";
import { listProducts } from "@/lib/products/repository";

export const runtime = "nodejs";
export const revalidate = 300;

/** Aktive Produkte für die Empfehlung (öffentliche Stammdaten, keine Kundendaten) */
export async function GET() {
  const products = (await listProducts()).filter((p) => p.active && p.salesMode !== "unavailable");
  return NextResponse.json({ products }, { headers: { "Cache-Control": "public, max-age=300" } });
}
