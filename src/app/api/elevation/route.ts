import { NextResponse } from "next/server";
import { z } from "zod";
import { providers } from "@/lib/providers/registry";
import { limited, NO_STORE, providerError } from "@/lib/server/api";
import { assessQuality, slopePercent, slopeStats } from "@/lib/terrain/slope";

export const runtime = "nodejs";

const Q = z
  .object({
    minLon: z.coerce.number().min(9).max(17.5),
    minLat: z.coerce.number().min(46).max(49.1),
    maxLon: z.coerce.number().min(9).max(17.5),
    maxLat: z.coerce.number().min(46).max(49.1),
  })
  .refine((v) => v.maxLon > v.minLon && v.maxLat > v.minLat, "ungültige Bounding-Box");

/**
 * Höhenraster (DGM 1 m) und Steigungskennzahlen für einen Ausschnitt.
 * Phase 1: Kennzahlen für die gesamte Bounding-Box. Phase 3: Maskierung je Mähzone, Heatmap-Kacheln.
 */
export async function GET(req: Request) {
  const lim = limited(req, "elevation", 20);
  if (lim) return lim;
  const parsed = Q.safeParse(Object.fromEntries(new URL(req.url).searchParams));
  if (!parsed.success) return NextResponse.json({ error: "invalid", message: parsed.error.issues[0]?.message }, { status: 400 });
  const { minLon, minLat, maxLon, maxLat } = parsed.data;
  try {
    const r = await providers.elevation().window([minLon, minLat, maxLon, maxLat]);
    const slopes = slopePercent(r.data);
    const stats = slopeStats(r.data, slopes);
    return NextResponse.json(
      {
        grid: { width: r.data.width, height: r.data.height, cellSize: r.data.cellSize, crs: r.data.crs, originX: r.data.originX, originY: r.data.originY },
        stats,
        quality: assessQuality(r.data.cellSize, stats.sampleCount),
        attribution: r.attribution,
        dataDate: r.dataDate,
      },
      { headers: NO_STORE },
    );
  } catch (e) {
    return providerError(e);
  }
}
