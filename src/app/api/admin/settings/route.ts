import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/admin/auth";
import { getSettings, saveSettings } from "@/lib/admin/store";
import { writeError } from "@/lib/admin/http";
import { NO_STORE } from "@/lib/server/api";

export const runtime = "nodejs";

const Settings = z.object({
  installation: z.object({ minutes: z.number().int().min(0).max(2000), centsPerMinute: z.number().int().min(0).max(100_000) }),
  travel: z.object({
    ratePerKmCents: z.number().int().min(0).max(10_000),
    minimumCents: z.number().int().min(0).max(1_000_000),
    maxOneWayKm: z.number().min(0).max(1000).nullable(),
    rounding: z.enum(["cent", "10cent", "50cent", "euro"]),
    kmRounding: z.enum(["none", "ceil_0_1", "ceil_1"]),
    freeTravel: z.boolean(),
  }),
  reserveBasePercent: z.number().int().min(25).max(100),
});

export async function GET() {
  const deny = await requireAdmin();
  if (deny) return deny;
  return NextResponse.json(await getSettings(), { headers: NO_STORE });
}

export async function PUT(req: Request) {
  const deny = await requireAdmin(req);
  if (deny) return deny;
  const parsed = Settings.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Ungültige Werte", issues: parsed.error.issues }, { status: 400 });
  try {
    await saveSettings(parsed.data);
  } catch (e) {
    return writeError(e);
  }
  return NextResponse.json(parsed.data, { headers: NO_STORE });
}

