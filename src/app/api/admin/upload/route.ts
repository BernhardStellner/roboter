import { mkdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin/auth";
import { writeError } from "@/lib/admin/http";
import { DATA_DIR, IMAGE_TYPES, PRODUCT_IMAGE_DIR } from "@/lib/admin/store";
import { listProducts } from "@/lib/products/repository";
import { NO_STORE } from "@/lib/server/api";

export const runtime = "nodejs";

const MAX_BYTES = 5 * 1024 * 1024;

/** Dateityp an den ersten Bytes erkennen (nicht am Dateinamen) */
function sniff(b: Uint8Array): ".jpg" | ".png" | ".webp" | ".svg" | null {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return ".jpg";
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return ".png";
  if (String.fromCharCode(...b.slice(0, 4)) === "RIFF" && String.fromCharCode(...b.slice(8, 12)) === "WEBP") return ".webp";
  const head = new TextDecoder().decode(b.slice(0, 512)).trimStart().toLowerCase();
  if (head.startsWith("<svg") || (head.startsWith("<?xml") && head.includes("<svg"))) return ".svg";
  return null;
}

/** Logo (PNG/JPG/WebP/SVG) oder Produktfoto (PNG/JPG/WebP) hochladen */
export async function POST(req: Request) {
  const deny = await requireAdmin(req);
  if (deny) return deny;
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  const kind = form?.get("kind");
  if (!(file instanceof File) || (kind !== "logo" && kind !== "product")) return NextResponse.json({ error: "Datei fehlt." }, { status: 400 });
  if (file.size > MAX_BYTES) return NextResponse.json({ error: "Die Datei ist größer als 5 MB." }, { status: 400 });
  const bytes = new Uint8Array(await file.arrayBuffer());
  const ext = sniff(bytes);
  if (!ext || (kind === "product" && ext === ".svg")) {
    return NextResponse.json({ error: kind === "logo" ? "Bitte PNG, JPG, WebP oder SVG hochladen." : "Bitte PNG, JPG oder WebP hochladen." }, { status: 400 });
  }
  if (ext === ".svg" && /<script|on\w+\s*=|javascript:/i.test(new TextDecoder().decode(bytes))) {
    return NextResponse.json({ error: "Das SVG enthält Skripte und wird nicht übernommen." }, { status: 400 });
  }

  let dir: string, base: string, exts: string[];
  if (kind === "logo") {
    dir = process.env.BRAND_DIR || path.join(DATA_DIR, "brand");
    base = "logo";
    exts = [".svg", ".png", ".webp", ".jpg"];
  } else {
    const id = String(form?.get("id") ?? "");
    if (!(await listProducts()).some((p) => p.id === id)) return NextResponse.json({ error: "Produkt unbekannt." }, { status: 400 });
    dir = PRODUCT_IMAGE_DIR;
    base = id;
    exts = Object.keys(IMAGE_TYPES);
  }
  try {
    await mkdir(dir, { recursive: true });
    // ältere Datei mit anderer Endung entfernen, damit das neue Bild gilt
    for (const e of exts) if (e !== ext) await unlink(path.join(dir, base + e)).catch(() => {});
    await writeFile(path.join(dir, base + ext), bytes);
  } catch (e) {
    return writeError(e);
  }
  return NextResponse.json({ ok: true }, { headers: NO_STORE });
}

/** hochgeladenes Produktfoto entfernen (Herstellerfoto bzw. Platzhalter gilt wieder) */
export async function DELETE(req: Request) {
  const deny = await requireAdmin(req);
  if (deny) return deny;
  const id = new URL(req.url).searchParams.get("id") ?? "";
  if (!/^[a-z0-9-]+$/.test(id)) return NextResponse.json({ error: "Produkt unbekannt." }, { status: 400 });
  for (const e of Object.keys(IMAGE_TYPES)) await unlink(path.join(PRODUCT_IMAGE_DIR, id + e)).catch(() => {});
  return NextResponse.json({ ok: true }, { headers: NO_STORE });
}
