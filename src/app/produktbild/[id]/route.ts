import { readFile } from "node:fs/promises";
import { uploadedProductImage } from "@/lib/admin/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Im Admin hochgeladenes Produktfoto aus dem Datenverzeichnis */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const img = await uploadedProductImage(id);
  if (!img) return new Response("Nicht gefunden", { status: 404 });
  const body = await readFile(img.file);
  return new Response(new Uint8Array(body), {
    headers: { "Content-Type": img.type, "Cache-Control": "public, max-age=86400", "X-Content-Type-Options": "nosniff" },
  });
}
