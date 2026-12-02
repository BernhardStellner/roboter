import type { OrthophotoProvider } from "./types";

/**
 * basemap.at (Verwaltungsgrundkarte Österreich), CC BY 4.0.
 * Pflicht-Namensnennung laut basemap.at: „Datenquelle: basemap.at“, mit Link auf basemap.at.
 *
 * Verifiziert am 2026-12-02 über WMTSCapabilities
 * (https://mapsneu.wien.gv.at/basemapneu/1.0.0/WMTSCapabilities.xml):
 * Template .../{Layer}/{Style}/google3857/{z}/{TileRow}/{TileCol} → also /{z}/{y}/{x}.
 * Orthofoto (bmaporthofoto30cm) bis Zoom 19, Zoom 20 liefert 404.
 * Die Kacheln werden direkt vom Browser geladen (keine personenbezogenen Daten außer IP/Kartenausschnitt).
 */
export const basemapProvider: OrthophotoProvider = {
  id: "basemap-at",
  tiles() {
    return {
      ortho: "https://mapsneu.wien.gv.at/basemap/bmaporthofoto30cm/normal/google3857/{z}/{y}/{x}.jpeg",
      street: "https://mapsneu.wien.gv.at/basemap/geolandbasemap/normal/google3857/{z}/{y}/{x}.png",
      // Beschriftung (Orte, Straßen, Hausnummern) als transparente Ebene über dem Luftbild
      overlay: "https://mapsneu.wien.gv.at/basemap/bmapoverlay/normal/google3857/{z}/{y}/{x}.png",
      maxZoom: 19,
      attribution: { text: "Datenquelle: basemap.at", url: "https://basemap.at", license: "CC BY 4.0" },
    };
  },
};
