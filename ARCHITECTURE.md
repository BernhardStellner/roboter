# Architektur – ROTH Mähroboter-Gartenplaner

## Überblick

```
Browser (Kunde)
 ├─ Next.js App Router (React 19, Tailwind 4)
 │   ├─ /            Landingpage (SSG, indexierbar)
 │   └─ /planer      Planer (Client, MapLibre GL + Terra Draw, noindex)
 ├─ Karte: MapLibre GL JS 5 + basemap.at-Kacheln (direkt vom Browser)
 ├─ Planung: nur localStorage auf dem Gerät, nichts wird am Server gespeichert
 └─ Anfrage (Phase 5): PDF im Browser erzeugen → POST /api/anfrage → Mail an office@roth-wt.com
    Erfolgsseite mit „PDF für meine Unterlagen“; bei Fehler PDF speichern + mailto (wie Biegekonfigurator)

Browser (Mitarbeiter)
 └─ /admin  Login, Produkte, Preise, Regeln, Einstellungen, Logo-Upload (noindex)

World4you vServer (Docker Compose)
 ├─ app: Next.js (Node 22)
 │   ├─ /api/geocode    → GeocodingProvider  (Photon in Entwicklung → BEV-Adressregister in Produktion)
 │   ├─ /api/parcels    → ParcelProvider     (BEV DKM WMS GetFeatureInfo)
 │   ├─ /api/landuse    → Nutzungsflächen    (BEV DKM_NFL: Gebäude, Gärten, befestigte Flächen)
 │   ├─ /api/elevation  → ElevationProvider  (BEV ALS DTM 1 m, COG-Range-Requests)
 │   ├─ /api/route      → RoutingProvider + PricingEngine (Anfahrt)
 │   ├─ /api/anfrage    → Mail mit PDF über SMTP, speichert nichts (Phase 5)
 │   ├─ /brand/logo     → hochgeladenes Logo aus dem Datenordner, sonst Standardlogo
 │   └─ Rate-Limit, Validierung (zod), klare Fehler bei Dienstausfall
 ├─ db: PostgreSQL 16 + PostGIS (nur Stammdaten, Port nicht öffentlich)
 ├─ osrm: eigener Routing-Server mit Österreich-Daten (Produktion)
 └─ Volume /data: Logo, Datenbank-Backups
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
| Datenbank | PostgreSQL + PostGIS im Container | Läuft auf dem eigenen World4you-Server, keine Fremdanbieter; nur Stammdaten |
| Kundendaten | Werden nicht gespeichert | Anfrage geht als Mail mit PDF ans Büro (Vorgabe ROTH, Muster Biegekonfigurator); minimiert DSGVO-Aufwand |
| Zugriffsschutz | DB nur aus dem App-Container erreichbar, Admin-Login mit scrypt-Passwort und signiertem Cookie | Keine öffentliche Datenbank-Schnittstelle; Schlüssel nie im Frontend |
| Preise | Cent-Integer, brutto; Preis-Tabellen unveränderlich (Trigger) | Keine Rundungsfehler; Preisänderungen bleiben nachvollziehbar |
| Mandanten | `organization_id` überall, eine Organisation im MVP | White-Label später ohne Umbau |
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

Fehler eines Dienstes werden als `ProviderUnavailableError` → HTTP 503 mit klarer Meldung zurückgegeben (keine stillen Fehler, keine Ersatzwerte).

## Datenbankschema

Datei: `db/migrations/001_init.sql` (getestet auf PostgreSQL 16 + PostGIS 3). Bewusst **ohne** Tabellen für Kunden, Projekte, Anfragen oder Angebote.

- Organisation/Benutzer: `organizations`, `users` (Mitarbeiter-Login, scrypt-Hash, Sperre nach Fehlversuchen; Rollen admin, sales, technician, management, readonly)
- Regeln: `settings` (u. a. Mail-Empfänger), `pricing_rules`, `recommendation_rules` (Gewichte, Kapazitätsreserve, Risikoregeln als JSON)
- Produkte: `manufacturers`, `products` (Vertriebsmodus, Priorität, Abverkauf-bis, Freigabestatus),
  `product_specifications` (Status verified/unverified/**unknown**, `manually_maintained` schützt ROTH-Pflege vor Import),
  `product_sources`, `product_imports` (Diff zur manuellen Freigabe),
  `product_prices` und `installation_prices` (historisiert, Änderung per Trigger verboten), `accessories`, `product_accessories`
- Protokoll: `audit_logs` (nur Mitarbeiteraktionen)
- Geodaten: `address_points` (BEV-Adressregister für eigene Adresssuche)

Rauchtest: `scripts/db-smoke-test.sql` (prüft auch, dass keine Kundentabellen existieren).

## Sicherheit und Datenschutz (Grundsätze)

- Kunden ohne Konto. Die Planung bleibt im Browser; der Server sieht Adresse und Geometrie nur für die Geodaten-Abfragen und speichert sie nicht.
- Kontaktdaten nur beim Absenden der Anfrage: Sie gehen per Mail an das Büro und werden nicht in der Datenbank abgelegt. Keine Eigentümerdaten, keine Protokollierung von Adresseingaben.
- Server-Validierung mit zod, Rate-Limit je IP im Speicher (eine Instanz auf dem vServer).
- Admin unter `/admin`: eigener Login, rollenbasierte Prüfung serverseitig, Audit-Log für Preis-, Regel- und Benutzeränderungen.
- Rechtstexte als „Entwurf“ markiert bis zur juristischen Prüfung.
- `robots.txt` sperrt `/planer`, `/admin`, `/api`; zusätzlich `noindex` auf diesen Seiten.
