import "server-only";
import type { LonLat } from "@/lib/geo/projection";
import { ProviderUnavailableError, type ProviderResult, type RouteResult, type RoutingProvider } from "./types";

/**
 * OSRM-kompatibler Routing-Dienst (Straßenkilometer, keine Luftlinie).
 *
 * Entwicklung: öffentlicher Demo-Server router.project-osrm.org (verifiziert 2026-12-02).
 *   ACHTUNG: Der Demo-Server ist laut Betreiber nur für Tests/Demos gedacht, ohne
 *   Verfügbarkeitszusage. Für den Produktivbetrieb eine eigene OSRM-Instanz mit
 *   Österreich-Extrakt (OpenStreetMap, ODbL) betreiben oder einen Dienst mit Vertrag nutzen
 *   und ROUTING_BASE_URL umstellen.
 */
export class OsrmRoutingProvider implements RoutingProvider {
  readonly id = "osrm";
  constructor(private readonly baseUrl: string) {}

  async route(from: LonLat, to: LonLat): Promise<ProviderResult<RouteResult>> {
    const url = `${this.baseUrl}/route/v1/driving/${from[0]},${from[1]};${to[0]},${to[1]}?overview=false&alternatives=false`;
    let json: { code?: string; routes?: { distance: number; duration: number }[] };
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(10_000), headers: { "User-Agent": "roth-gartenplaner/0.1" } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      json = await res.json();
    } catch (e) {
      throw new ProviderUnavailableError(this.id, `Routing nicht erreichbar (${(e as Error).message})`);
    }
    const r = json.routes?.[0];
    if (json.code !== "Ok" || !r || !Number.isFinite(r.distance)) throw new ProviderUnavailableError(this.id, `keine Route (${json.code ?? "unbekannt"})`);
    return {
      data: { distanceM: r.distance, durationS: r.duration },
      attribution: { text: "Routing: © OpenStreetMap-Mitwirkende", url: "https://www.openstreetmap.org/copyright", license: "ODbL 1.0" },
    };
  }
}
