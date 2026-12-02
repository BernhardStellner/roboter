import "server-only";
import type { LonLat } from "@/lib/geo/projection";
import { ProviderUnavailableError, type GeocodeHit, type GeocodingProvider, type ProviderResult } from "./types";

/**
 * Photon (OpenStreetMap-Daten) – Autocomplete-fähige Adresssuche.
 *
 * Entwicklung: öffentlicher Server photon.komoot.io (verifiziert 2026-12-02), nur faire Nutzung.
 * Produktion: geplant ist eine eigene Adresssuche auf Basis des amtlichen
 * BEV-Adressregisters (Open Data, CC BY 4.0, Import in PostGIS, Tabelle address_points),
 * damit Kundenadressen nicht an Dritte gehen. Siehe DATA_SOURCES.md.
 *
 * Bekannte Schwäche (getestet): "Heidenreichsteiner Straße 27 Waidhofen" lieferte bei Photon
 * zuerst eine gleichnamige Adresse in Vitis. Daher immer PLZ/Ort mitanzeigen und Kunde bestätigen lassen.
 */
export class PhotonGeocodingProvider implements GeocodingProvider {
  readonly id = "photon";
  constructor(private readonly baseUrl: string) {}

  async search(query: string, opts?: { limit?: number; near?: LonLat }): Promise<ProviderResult<GeocodeHit[]>> {
    const p = new URLSearchParams({ q: query, lang: "de", limit: String(opts?.limit ?? 6) });
    // Österreich (grob) als Suchbereich
    p.set("bbox", "9.5,46.3,17.2,49.1");
    if (opts?.near) {
      p.set("lon", String(opts.near[0]));
      p.set("lat", String(opts.near[1]));
    }
    let json: { features?: { geometry: { coordinates: [number, number] }; properties: Record<string, string> }[] };
    try {
      const res = await fetch(`${this.baseUrl}/api/?${p}`, { signal: AbortSignal.timeout(6_000), headers: { "User-Agent": "roth-gartenplaner/0.1" } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      json = await res.json();
    } catch (e) {
      throw new ProviderUnavailableError(this.id, `Adresssuche nicht erreichbar (${(e as Error).message})`);
    }
    const hits: GeocodeHit[] = (json.features ?? [])
      .filter((f) => f.properties.countrycode === "AT")
      .map((f) => {
        const pr = f.properties;
        const street = pr.street ?? (pr.type === "street" ? pr.name : undefined);
        const line1 = [street, pr.housenumber].filter(Boolean).join(" ") || pr.name;
        const line2 = [pr.postcode, pr.city ?? pr.town ?? pr.village ?? pr.district].filter(Boolean).join(" ");
        return {
          label: [line1, line2].filter(Boolean).join(", "),
          position: f.geometry.coordinates,
          street,
          houseNumber: pr.housenumber,
          postcode: pr.postcode,
          city: pr.city ?? pr.town ?? pr.village,
          precise: Boolean(pr.housenumber),
        };
      });
    return { data: hits, attribution: { text: "Adresssuche: © OpenStreetMap-Mitwirkende", url: "https://www.openstreetmap.org/copyright", license: "ODbL 1.0" } };
  }
}
