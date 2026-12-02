import { NextResponse } from "next/server";
import { z } from "zod";
import { providers } from "@/lib/providers/registry";
import { calculateTravelCost, DEFAULT_TRAVEL_CONFIG } from "@/lib/pricing/travel";
import { COMPANY } from "@/lib/config/company";
import { limited, NO_STORE } from "@/lib/server/api";
import { ProviderUnavailableError } from "@/lib/providers/types";

const Q = z.object({ lon: z.coerce.number().min(9).max(17.5), lat: z.coerce.number().min(46).max(49.1) });

/** Anfahrt vom Firmenstandort zur Installationsadresse inkl. Kosten. Bei Routing-Ausfall: Status "pending", keine Luftlinie. */
export async function GET(req: Request) {
  const lim = limited(req, "route", 30);
  if (lim) return lim;
  const parsed = Q.safeParse(Object.fromEntries(new URL(req.url).searchParams));
  if (!parsed.success) return NextResponse.json({ error: "invalid" }, { status: 400 });
  // TODO Phase 4: Konfiguration aus pricing_rules laden statt Default
  const cfg = DEFAULT_TRAVEL_CONFIG;
  try {
    const r = await providers.routing().route(COMPANY.origin, [parsed.data.lon, parsed.data.lat]);
    return NextResponse.json({ route: r.data, attribution: r.attribution, travel: calculateTravelCost(r.data.distanceM, cfg) }, { headers: NO_STORE });
  } catch (e) {
    if (e instanceof ProviderUnavailableError) {
      return NextResponse.json({ route: null, travel: calculateTravelCost(null, cfg), message: "Anfahrt wird noch kalkuliert." }, { headers: NO_STORE });
    }
    throw e;
  }
}
