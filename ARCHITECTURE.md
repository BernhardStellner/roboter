# Architektur – ROTH Mähroboter-Gartenplaner

## Überblick

```
Browser (Kunde)  –  statische Seiten vom World4you-Webspace (Next.js-Export, Ordner out/)
 ├─ /            Landingpage (indexierbar)
 ├─ /planer/     Planer (MapLibre GL + Terra Draw, noindex)
 ├─ Planung: nur localStorage auf dem Gerät, nichts wird am Server gespeichert
 ├─ Geodienste direkt aus dem Browser (src/lib/endpoints/*, aufgerufen über apiFetch):
 │   ├─ geocode   → Photon
 │   ├─ parcels   → BEV DKM WMS GetFeatureInfo
 │   ├─ landuse   → BEV DKM_NFL (Gebäude, Gärten, befestigte Flächen)
 │   ├─ elevation / slope → BEV ALS DTM 1 m (COG-Range-Requests)
 │   └─ route     → OSRM + PricingEngine (Anfahrt)
 └─ Anfrage: PDF im Browser → formsubmit.co → Mail an garten@roth-wt.com (wie Biegekonfigurator)
    Erfolgsseite mit „PDF für meine Unterlagen“; bei Fehler PDF speichern + mailto

Browser (Mitarbeiter)
 └─ /admin/  Login, Produkte, Preise, Regeln, Fotos, CSV, Logo (noindex)
       └─ /admin-api/index.php (PHP) schreibt nur in /daten/:
          einstellungen.json, produkte.json, bilder/, logo.*, zugang.php (Passwort-Hash)
          Der Planer liest /daten/*.json beim Laden; fehlen sie, gelten die Standardwerte.
```

## Entscheidungen

| Thema | Entscheidung | Begründung |
|---|---|---|
| Framework | Next.js 15 App Router, TypeScript strikt | Vorgabe, SSR/SSG für SEO, API-Routen im selben Projekt |
| Karte | **MapLibre GL JS** | Rasterkacheln von basemap.at (EPSG:3857) direkt nutzbar, WebGL-Performance mobil, freie Lizenz (BSD). OpenLayers wäre bei Nicht-3857-Projektionen stärker, wird aber nicht benötigt: Österreich-Projektionen (31256, 3035) rechnen wir serverseitig/mit proj4. |
| Zeichnen | **Terra Draw** (+ MapLibre-Adapter) | Polygone, Rechtecke, Kreise, Freihand, Punktverschiebung, Snapping, Validierung; aktiv gepflegt. Der React-Zustand bleibt die einzige Wahrheit, Terra Draw wird daraus befüllt (Rückgängig funktioniert). Terra Draw kennt keine Löcher: Hindernisse sind eigene Polygone und werden bei der Fläche abgezogen. |
| Geometrie | proj4 + polygon-clipping, Turf für Hilfsfunktionen | Flächen in **lokaler Transversaler Mercator-Projektion** um das Grundstück (Verzerrung vernachlässigbar). Web-Mercator-Flächen wären in Österreich ~2,3× zu groß. Vereinigung/Differenz verhindert Doppelzählung. Koordinaten werden auf 1 mm gerastert (Stabilität der Verschneidung). |
| Höhen | geotiff.js mit HTTP-Range auf BEV-COG | Kein eigener Höhendaten-Speicher nötig, nur wenige 100 KB je Abfrage |
| Steigung | Horn-Gradient (3×3) auf DGM 1 m | Standardverfahren; P95 und „maximal plausibel“ = P99 statt Einzelmaximum gegen Ausreißer |
| Hosting | Statischer Export + PHP auf World4you-Webspace (FTP) | Vorgabe ROTH; keine Server-Wartung, kein SMTP, keine Datenbank |
| Kundendaten | Werden nicht gespeichert | Anfrage geht als Mail mit PDF ans Büro (Vorgabe ROTH, Muster Biegekonfigurator); minimiert DSGVO-Aufwand |
| Zugriffsschutz | Admin-Login mit PBKDF2-Passwort, Sitzungs-Cookie, Origin-Prüfung; /daten/ sperrt PHP-Dateien per .htaccess | Keine Schlüssel im Frontend |
| Preise | Cent-Integer, brutto | Keine Rundungsfehler |
| CI | Petrol #009397 und Orange #ef7e1a aus dem ROTH-Logo; Buttons #007f83 (Kontrast 4,8:1) | Barrierearm lesbar |

## Module (Provider-Architektur)

Alle Schnittstellen in `src/lib/providers/types.ts`; jede Antwort enthält die Namensnennung (`attribution`) und – wo bekannt – den Datenstand.

| Schnittstelle | Implementierung jetzt | Ausfallverhalten |
|---|---|---|
| `GeocodingProvider` | `PhotonGeocodingProvider` | Hinweis, Karte manuell verschieben |
| `OrthophotoProvider` | `basemapProvider` | Umschalten auf Straßenkarte |
| `ParcelProvider` | `BevDkmWmsParcelProvider` | vollständig manuelles Einzeichnen |
| Nutzungsflächen | `BevDkmLandUseProvider` + `buildSuggestions` | keine Vorschläge, manuelles Einzeichnen |
| `ElevationProvider` | `BevAlsDtmProvider` | Kundenfragen zur Steigung, Qualität „unzureichend“ |
| `RoutingProvider` | `OsrmRoutingProvider` | Anfahrt „wird noch kalkuliert“, keine Luftlinie |
| `PricingEngine` | `src/lib/pricing/*` | – |
| `RecommendationEngine`, `SimulationEngine`, `ProductImportProvider`, Mailversand | Phase 3–5 | – |

Fehler eines Dienstes werden als `ProviderUnavailableError` → Status 503 mit klarer Meldung an die Oberfläche gegeben (keine stillen Fehler, keine Ersatzwerte).
