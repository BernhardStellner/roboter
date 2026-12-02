import { requireAdmin } from "@/lib/admin/auth";
import { toCsv } from "@/lib/admin/csv";
import { listProducts } from "@/lib/products/repository";

export const runtime = "nodejs";

/** Preisliste als CSV (öffnet in Excel), dient auch als Vorlage für den Import */
export async function GET() {
  const deny = await requireAdmin();
  if (deny) return deny;
  const csv = toCsv(await listProducts());
  const date = new Date().toISOString().slice(0, 10);
  return new Response(csv, {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="roth-maehroboter-preise-${date}.csv"`, "Cache-Control": "no-store" },
  });
}
