import { NextResponse } from "next/server";
import { z } from "zod";
import { providers } from "@/lib/providers/registry";
import { limited, NO_STORE, providerError } from "@/lib/server/api";

const Q = z.object({
  lon: z.coerce.number().min(9).max(17.5),
  lat: z.coerce.number().min(46).max(49.1),
  radius: z.coerce.number().min(0).max(80).optional(),
});

export async function GET(req: Request) {
  const lim = limited(req, "parcels", 60);
  if (lim) return lim;
  const parsed = Q.safeParse(Object.fromEntries(new URL(req.url).searchParams));
  if (!parsed.success) return NextResponse.json({ error: "invalid", message: "Position außerhalb Österreichs oder ungültig." }, { status: 400 });
  try {
    const r = await providers.parcels().parcelsAt([parsed.data.lon, parsed.data.lat], { radiusM: parsed.data.radius });
    return NextResponse.json(r, { headers: NO_STORE });
  } catch (e) {
    return providerError(e);
  }
}
