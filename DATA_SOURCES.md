# Datenquellen – ROTH Mähroboter-Gartenplaner

Stand der Prüfung: **2. Dezember 2026**. Alle Einträge mit „verifiziert“ wurden an diesem Tag praktisch abgerufen
(aus dem Browser und serverseitig aus der Entwicklungsumgebung). Nichts in dieser Liste ist geschätzt oder erfunden.
Wo etwas nicht geprüft werden konnte, steht das ausdrücklich dabei.

## Übersicht

| Zweck | Quelle | Status | Lizenz / Bedingungen | Im Code |
|---|---|---|---|---|
| Luftbild (Orthofoto) | basemap.at `bmaporthofoto30cm` (WMTS) | ✅ verifiziert, Zoom 0–19 | CC BY 4.0, „Datenquelle: basemap.at“ mit Link | `src/lib/providers/basemap.ts` |
| Straßenkarte | basemap.at `geolandbasemap` (WMTS) | ✅ verifiziert | CC BY 4.0 (wie oben) | `basemap.ts` |
| Grundstücksgrenzen | BEV Digitale Katastralmappe, WMS `BEVdataKAT` (GetFeatureInfo) | ✅ verifiziert | CC BY 4.0 (laut BEV-Metadaten) | `src/lib/providers/bev-parcels.ts` |
| Nutzungsflächen (u. a. Gebäude, Gärten) | BEV WMS Layer `DKM_NFL` | ✅ verifiziert, Nutzungscodes zugeordnet | CC BY 4.0 | `src/lib/providers/bev-landuse.ts` |
| Geländehöhe (DGM 1 m) | BEV ALS-Höhenraster DTM, Cloud-Optimized GeoTIFF | ✅ verifiziert, Stichtag 15.09.2025 | CC BY 4.0 | `src/lib/providers/bev-elevation.ts`, 3D-Ansicht `src/lib/terrain/terrain3d.ts` (Kacheln im Browser, Attribution in der Karte) |
| Oberflächenhöhe (DOM 1 m) | BEV ALS-Höhenraster DSM, Cloud-Optimized GeoTIFF, gleiche Kachelung wie DTM | ✅ verifiziert (Range-Requests), Stichtag 15.09.2025 | CC BY 4.0 | `bev-elevation.ts` (model DSM) |
| Luftbildfarbe für die Erkennung | basemap.at Orthofoto Zoom 19, serverseitig ausgewertet | ✅ verifiziert | CC BY 4.0, Namensnennung wie oben | `src/lib/providers/ortho-sampler.ts` |
| Geländehöhe Ersatz (10 m) | Land NÖ OGD „Digitales Geländemodell – 10m“ | 📄 laut OGD-Liste vorhanden, nicht heruntergeladen | Quellenangabe „NÖGIS, Land NÖ“ | Fallback, Phase 3 |
| Adresssuche (Entwicklung) | Photon (photon.komoot.io), OSM-Daten | ✅ verifiziert | ODbL; öffentlicher Server nur für faire Nutzung | `src/lib/providers/geocoding.ts` |
| Adresssuche (Produktion, geplant) | BEV Adressregister Open Data (GeoPackage) | ✅ Download-Datei vorhanden (1,66 GB, Stichtag 01.10.2026) | lt. BEV-Katalog unentgeltlich, Lizenz vor Import im Metadatensatz bestätigen | Tabelle `address_points` |
| Routing (Entwicklung) | OSRM-Demo (router.project-osrm.org) | ✅ verifiziert | OSM/ODbL; Demo-Server, **nicht für Produktion** | `src/lib/providers/routing.ts` |
| Routing (Produktion, geplant) | eigene OSRM-Instanz mit Österreich-Extrakt aus OpenStreetMap | ⏳ aufzusetzen | ODbL (Namensnennung „© OpenStreetMap-Mitwirkende“) | gleiche Schnittstelle |
| Gebäude (Ergänzung) | OpenStreetMap über Overpass API | ✅ erreichbar (13 Gebäude im Test-Ausschnitt) | ODbL; öffentliche Overpass-Server mit Nutzungslimits | Phase 2 |
| NÖ Atlas | atlas.noe.gv.at | ❌ nicht verwendet | – | – |

## Details

### basemap.at

- Capabilities: `https://mapsneu.wien.gv.at/basemapneu/1.0.0/WMTSCapabilities.xml` (HTTP 200, `Fees: none`).
- Kachel-Template laut Capabilities: `https://mapsneu.wien.gv.at/basemap/{layer}/{style}/google3857/{TileMatrix}/{TileRow}/{TileCol}.{ext}`,
  also `…/{z}/{y}/{x}`. Orthofoto: `bmaporthofoto30cm/normal/…jpeg`; Karte: `geolandbasemap/normal/…png`.
- Zoomstufe 19 liefert Kacheln, Zoom 20 liefert 404 → `maxzoom: 19`, MapLibre vergrößert darüber.
- Weitere Layer verfügbar: `bmapgrau`, `bmaphidpi`, `bmapoverlay`, `bmapgelaende` (Schummerung), `bmapoberflaeche`.
- Koordinatensysteme: EPSG:3857 und EPSG:31256.
- Nutzungsbedingungen (basemap.at, Abschnitt Nutzungsbedingungen): CC BY 4.0, privat und kommerziell frei nutzbar.
  Namensnennung „Datenquelle: basemap.at“ bzw. „Grundkarte: basemap.at“, „basemap.at“ als Link. Umgesetzt in der Kartenattribution und im Footer.
- Aktualität: laut basemap.at ca. alle zwei Monate. **Ein Luftbild ist kein Nachweis des aktuellen Zustands** – der Kunde bestätigt die Flächen.
- Datenschutz: Kacheln lädt der Browser des Kunden direkt; der Kartenserver sieht IP-Adresse und Kartenausschnitt. In der Datenschutzerklärung erwähnen.

### BEV – Digitale Katastralmappe (Grundstücke)

- Dienst: `https://data.bev.gv.at/geoserver/BEVdataKAT/wms` (WMS 1.3.0). Layer: `DKM_GST` (Grundstücke), `DKM_NFL` (Nutzungsflächen), `KAT_DKM_GST-NFL`.
- Metadaten (BEV-Katalog, Datensatz „WMS Kataster Nutzungsflächen Stichtag“): öffentlicher Zugang ohne Einschränkungen, „Standardlizenz CC-BY-4.0“.
- **GetFeatureInfo mit `INFO_FORMAT=application/json` liefert die Grundstücksgeometrie** samt Attributen `KG` (Katastralgemeinde), `GNR` (Grundstücksnummer), `RSTATUS`, `MST`.
  Getestet am Firmenstandort: KG 21194, Gst. 629/1, 45 Stützpunkte, Fläche ca. 14 578 m².
- Wichtig: In **EPSG:3857 abfragen**. In EPSG:4326 rundet der Server die Koordinaten auf drei Nachkommastellen (~100 m) – unbrauchbar.
- Mit `BUFFER` (GeoServer-Parameter) und `FEATURE_COUNT` lassen sich mehrere angrenzende Grundstücke/Nutzungsflächen abfragen.
- Nutzungscodes (Attribut `NS`) laut BEV „Schnittstellenbeschreibung Katastralmappe SHP V2.9“ (04.12.2024), Tabelle 8. Verwendet: 41 Gebäude → Hindernis „Haus“; 42 Parkplätze, 83 Gebäudenebenflächen, 95 Straßenverkehrsanlagen → „nicht mähen“; 52 Gärten → Mähfläche. Alles nur als Vorschlag: Die Nutzungsflächen sind Verwaltungsdaten und können veraltet sein (Test: ein großer Parkplatz war nicht als befestigte Fläche eingetragen).
- WFS-Endpunkt (`…/BEVdataKAT/wfs`) antwortet mit `ServiceUnavailable` → nicht genutzt.
- Alternative/Ausfallsicherheit: Stichtagsdaten als Download (GeoPackage national, EPSG:31287, 35 GB, Stichtag 01.10.2026; Shapefile je Bundesland).
  Damit könnte ein eigener Parzellen-Dienst in PostGIS betrieben werden (nur Waldviertel importieren).
- Genauigkeit: Laut BEV entspricht die DKM grundsätzlich der Genauigkeit der analogen Katastralmappe; Grenzen können um mehrere Meter abweichen.
  Im UI heißt es deshalb „ungefähre Grundstücksgrenze“. Keine Eigentümerdaten – der Dienst enthält keine, wir fragen keine ab.

### BEV – ALS-Geländehöhenraster 1 m (DGM)

- Kacheln: `https://data.bev.gv.at/download/ALS/DTM/20250915/ALS_DTM_CRS3035RES50000mN{N}E{E}.tif`, 50 × 50 km in EPSG:3035 (LAEA Europe).
  Der Dateiname nennt die **linke untere Ecke** (verifiziert über GeoTIFF-Origin: Kachel N2850000E4700000 reicht von N 2 849 999,5 bis 2 900 000,5).
- Format (aus dem Datei-Header gelesen): BigTIFF, Cloud-Optimized GeoTIFF (GDAL-Layout `IFDS_BEFORE_DATA`), 50 001 × 50 001 Pixel, Float32, LZW + Prädiktor, 512 × 512 Blöcke, NoData −9999.
  Server unterstützt HTTP-Range-Requests (`206 Partial Content`) → es werden nur die benötigten Blöcke geladen, nicht die 4,7-GB-Datei.
- Test Firmenstandort: Höhen 503,7–507,3 m, mittlere Steigung 3,7 %, P95 9,5 %, Antwortzeit ca. 6 s beim ersten Abruf (Header), danach schneller.
- Lizenz laut Metadaten: „Standardlizenz CC-BY-4.0“. Namensnennung „BEV“ in Analyse und PDF.
- Aktualität: Stichtag 15.09.2025; die Befliegungsjahre je Gebiet stehen im BEV-Dokument „Aktualitaetsstand_ALS_2025_Meta_DTM_DSM.pdf“ – für die Datenqualitätsanzeige einlesen (Phase 3).
- Es gibt parallel das Oberflächenmodell (DSM) – **für Steigungen wird ausschließlich das DTM verwendet**.

### Adresssuche

- Photon (OSM) funktioniert und liefert Autocomplete-taugliche Ergebnisse. Beobachtung im Test: Die Suche „Heidenreichsteiner Straße 27 Waidhofen“
  lieferte zuerst eine gleichnamige Adresse in **Vitis**, erst danach Waidhofen. Daher zeigt die Auswahlliste immer PLZ und Ort, und der Kunde bestätigt das Grundstück auf dem Luftbild.
- Nominatim (nominatim.openstreetmap.org) funktioniert ebenfalls, ist laut Nutzungsrichtlinie aber **nicht für Autocomplete** und nur für geringe Last gedacht → nicht eingesetzt.
- Für den Produktivbetrieb empfohlen: eigene Adresssuche aus dem **amtlichen BEV-Adressregister** (GeoPackage `AT-INSPIRE_AD_Address_20261001.gpkg`, abrufbar).
  Vorteile: amtliche Daten, keine Weitergabe von Kundenadressen an Dritte, kein Rate-Limit. Tabelle `address_points` mit Trigramm-Index ist im Schema vorbereitet.
- adressregister.at bietet eine Web-Oberfläche, aber keine dokumentierte API → nicht verwendet.

### Routing

- OSRM-Demo liefert Straßenkilometer (Test: Firmenstandort → Raum Zwettl/Gmünd 38,6 km einfach → 77,2 km gesamt → 46,31 EUR bei 0,60 EUR/km).
- Die Demo ist ausdrücklich nur zum Testen gedacht. Produktion: eigene OSRM-Instanz (Docker, Österreich-Extrakt aus OpenStreetMap, nur Profil „car“) –
  ein kleiner Server reicht. Alternativ ein Dienst mit Vertrag (z. B. openrouteservice mit API-Schlüssel); dann Nutzungsbedingungen prüfen.
- **Fällt das Routing aus, wird keine Luftlinie verwendet** – die Anfahrt wird als „wird noch kalkuliert“ angezeigt.

### NÖ Atlas / Land Niederösterreich

- atlas.noe.gv.at ist eine WebGIS-Anwendung; die von ihr genutzten Schnittstellen sind nicht als öffentliche API dokumentiert → nicht verwendet.
- Land NÖ OGD (noe.gv.at, Kategorie „Geographie & Planung“): DGM und DOM mit 10 m Raster (EPSG:31259) als Download – gröber als BEV 1 m, nur als Ersatz.
- Land NÖ Geodaten-Download: Daten im System BMN M34, „mit Quellenangabe (NÖGIS, Land NÖ) frei verwendbar“.

## Automatische Erkennung (Schritt „Analyse“)

- Objekthöhe = Oberflächenmodell (DSM) minus Geländemodell (DTM), 1-m-Raster. Ab 1 m Höhe: Objekt. Glatte, nicht grüne Objekte = Gebäude/Nebengebäude, raue oder grüne = Vegetation (Baum über lokale Höhenmaxima, Hecke wenn langgestreckt).
- Luftbildfarbe je m²: Grünanteil → Rasen; hell und blau/türkis → Pool; grau, wenig gesättigt, hell → befestigte Fläche; braun → Beet/offener Boden. Dunkle Schatten werden nicht klassifiziert.
- Kataster-Gebäude liefern saubere Umrisse und werden mit dem Höhenmodell gegengeprüft („sicher“ bzw. „unsicher“).
- Grenzen: Die ALS-Befliegung kann älter sein als das Luftbild (gefällte Bäume, neue Gebäude). Unter Baumkronen wird Rasen angenommen. Alles bleibt Vorschlag; Schwellen stehen in `src/lib/detect/classify.ts`.

## Pflicht-Namensnennungen (UI und PDF)

- „Datenquelle: basemap.at“ (verlinkt)
- „Kataster: BEV – Digitale Katastralmappe, CC BY 4.0“
- „Höhendaten: BEV – ALS Geländehöhenraster 1 m, CC BY 4.0“
- „© OpenStreetMap-Mitwirkende“ (verlinkt auf openstreetmap.org/copyright), sobald Adresssuche, Routing oder Gebäude aus OSM genutzt werden

## Herstellerlogos und Produktbilder

- Herstellerlogos werden **nicht** eingebunden, solange keine schriftliche Freigabe vorliegt. Auf der Landingpage stehen die Markennamen als Text.
- Eigenes Logo „ROTH powered by LET'S DOIT“: von ROTH bereitgestellt (02.12.2026), Datei `public/brand/logo-default.png`, austauschbar.
- Produktbilder nur aus Händlermaterial mit dokumentierter Nutzungserlaubnis (Feld `image_license_note`). Keine Übernahme von Herstellertexten – Beschreibungen werden selbst formuliert.
- Technische Daten (Fakten) werden mit Quelle und Abrufdatum gespeichert (`product_sources`).
