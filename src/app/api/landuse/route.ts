import { NextResponse } from "next/server";
import { z } from "zod";
import { providers } from "@/lib/providers/registry";
import { limited, NO_STORE, providerError } from "@/lib/server/api";

const Q = z.object({
  lon: z.coerce.number().min(9).max(17.5),
  lat: z.coerce.number().min(46).max(49.1),
  radius: z.coerce.number().min(10).max(160).default(100),
});

/** Nutzungsflächen (Gebäude, Gärten, …) aus der DKM als Grundlage für automatische Vorschläge */
export async function GET(req: Request) {
  const lim = limited(req, "landuse", 30);
  if (lim) return lim;
  const parsed = Q.safeParse(Object.fromEntries(new URL(req.url).searchParams));
  if (!parsed.success) return NextResponse.json({ error: "invalid" }, { status: 400 });
  try {
    const r = await providers.landUse().areasAround([parsed.data.lon, parsed.data.lat], parsed.data.radius);
    return NextResponse.json(r, { headers: NO_STORE });
  } catch (e) {
    return providerError(e);
  }
}
