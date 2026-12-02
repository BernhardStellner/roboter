import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { DATA_DIR } from "@/lib/admin/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Aktuelles Firmenlogo. Ein im Admin-Bereich hochgeladenes Logo liegt im Datenverzeichnis
 * (BRAND_DIR, Docker-Volume) und ersetzt das mitgelieferte Standardlogo ohne neues Deployment.
 */
const TYPES: Record<string, string> = { ".svg": "image/svg+xml", ".png": "image/png", ".webp": "image/webp", ".jpg": "image/jpeg" };

export async function GET() {
  const dir = process.env.BRAND_DIR || path.join(DATA_DIR, "brand");
  for (const ext of Object.keys(TYPES)) {
    const file = path.join(dir, `logo${ext}`);
    try {
      const s = await stat(file);
      const body = await readFile(file);
      return new Response(new Uint8Array(body), {
        headers: {
          "Content-Type": TYPES[ext],
          "Cache-Control": "public, max-age=300",
          ETag: `"${s.mtimeMs.toString(36)}"`,
          "X-Content-Type-Options": "nosniff",
          "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'",
        },
      });
    } catch {
      /* nächstes Format */
    }
  }
  const fallback = await readFile(path.join(process.cwd(), "public", "brand", "logo-default.png"));
  return new Response(new Uint8Array(fallback), { headers: { "Content-Type": "image/png", "Cache-Control": "public, max-age=300" } });
}
