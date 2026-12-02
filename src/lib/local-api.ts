import * as detect from "@/lib/endpoints/detect";
import * as elevation from "@/lib/endpoints/elevation";
import * as geocode from "@/lib/endpoints/geocode";
import * as landuse from "@/lib/endpoints/landuse";
import * as parcels from "@/lib/endpoints/parcels";
import * as products from "@/lib/endpoints/products";
import * as route from "@/lib/endpoints/route";
import * as slope from "@/lib/endpoints/slope";

/**
 * Die Seite läuft als statische Seite ohne eigenen Server (World4you-Webspace).
 * Die früheren /api-Routen laufen deshalb direkt im Browser; diese Funktion ersetzt fetch("/api/…").
 * Die Geodienste (BEV, basemap.at, OSRM, Photon) erlauben den direkten Zugriff aus dem Browser (CORS).
 */
type Handler = { GET?: (req: Request) => Promise<Response>; POST?: (req: Request) => Promise<Response> };
const ROUTES: Record<string, Handler> = { detect, elevation, geocode, landuse, parcels, products, route, slope };

export async function apiFetch(url: string, init?: RequestInit): Promise<Response> {
  const u = new URL(url, typeof location !== "undefined" ? location.origin : "http://localhost");
  const name = u.pathname.replace(/^\/api\//, "").replace(/\/$/, "");
  const method = (init?.method ?? "GET").toUpperCase() as "GET" | "POST";
  const h = ROUTES[name]?.[method];
  if (!h) return Response.json({ error: "not_found" }, { status: 404 });
  try {
    return await h(new Request(u, init));
  } catch (e) {
    console.error(e);
    return Response.json({ error: "internal" }, { status: 500 });
  }
}
