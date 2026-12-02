/** Läuft im Browser (statische Seite auf dem World4you-Webspace), früher eine Server-Route. */
import { z } from "zod";
import { providers } from "@/lib/providers/registry";
import { NO_STORE, providerError } from "./common";

const Q = z.object({ q: z.string().trim().min(3).max(120) });

export async function GET(req: Request) {
  const parsed = Q.safeParse(Object.fromEntries(new URL(req.url).searchParams));
  if (!parsed.success) return Response.json({ error: "invalid", message: "Bitte mindestens 3 Zeichen eingeben." }, { status: 400 });
  try {
    // Suche bevorzugt rund um den Firmenstandort (Waldviertel)
    const r = await providers.geocoding().search(parsed.data.q, { limit: 6, near: [15.2771, 48.8179] });
    // Adresseingaben werden nicht protokolliert (Datenschutz)
    return Response.json(r, { headers: NO_STORE });
  } catch (e) {
    return providerError(e);
  }
}
