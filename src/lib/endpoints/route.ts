/** Läuft im Browser (statische Seite auf dem World4you-Webspace), früher eine Server-Route. */
import { z } from "zod";
import { providers } from "@/lib/providers/registry";
import { loadSiteData } from "@/lib/site-data";
import { calculateTravelCost } from "@/lib/pricing/travel";
import { COMPANY } from "@/lib/config/company";
import { NO_STORE } from "./common";
import { ProviderUnavailableError } from "@/lib/providers/types";

const Q = z.object({ lon: z.coerce.number().min(9).max(17.5), lat: z.coerce.number().min(46).max(49.1) });

/** Anfahrt vom Firmenstandort zur Installationsadresse inkl. Kosten. Bei Routing-Ausfall: Status "pending", keine Luftlinie. */
export async function GET(req: Request) {
  const parsed = Q.safeParse(Object.fromEntries(new URL(req.url).searchParams));
  if (!parsed.success) return Response.json({ error: "invalid" }, { status: 400 });
  const cfg = (await loadSiteData()).settings.travel;
  try {
    const r = await providers.routing().route(COMPANY.origin, [parsed.data.lon, parsed.data.lat]);
    return Response.json({ route: r.data, attribution: r.attribution, travel: calculateTravelCost(r.data.distanceM, cfg) }, { headers: NO_STORE });
  } catch (e) {
    if (e instanceof ProviderUnavailableError) {
      return Response.json({ route: null, travel: calculateTravelCost(null, cfg), message: "Anfahrt wird noch kalkuliert." }, { headers: NO_STORE });
    }
    throw e;
  }
}
