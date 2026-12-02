# Architektur – ROTH Mähroboter-Gartenplaner

## Überblick

```
Browser (Kunde / Mitarbeiter)
 ├─ Next.js App Router (React 19, Tailwind 4)
 │   ├─ /            Landingpage (SSG, indexierbar)
 │   ├─ /planer      Planer (Client, MapLibre GL, noindex)
 │   └─ /admin       Vertrieb & Verwaltung (Phase 5, Login, noindex)
 ├─ Karte: MapLibre GL JS 5 + basemap.at-Kacheln (direkt vom Browser)
 └─ Zwischenspeicher: localStorage (Planung, nur auf dem Gerät)

Next.js-Server (Vercel, Region Frankfurt fra1, Node-Runtime)
 ├─ /api/geocode    → GeocodingProvider  (Photon → später eigene BEV-Adresssuche)
 ├─ /api/parcels    → ParcelProvider     (BEV DKM WMS GetFeatureInfo)
 ├─ /api/elevation  → ElevationProvider  (BEV ALS DTM 1 m, COG-Range-Requests)
 ├─ /api/route      → RoutingProvider + PricingEngine (Anfahrt)
 ├─ (Phase 3–5) /api/recommend, /api/leads, /api/quotes, /api/files …
 └─ Rate-Limit, Validierung (zod), einheitliche Fehler bei Dienstausfall

Datenhaltung (Supabase, EU-Region)
 ├─ PostgreSQL 15+ mit PostGIS (Schema: supabase/migrations)
 ├─ Storage: privater Bucket für Fotos/PDFs, nur signierte, befristete Links
 └─ Auth: Mitarbeiter-Logins (E-Mail + Passwort/MFA), Rollen in Tabelle users

Hintergrundaufgaben (Phase 4/5)
 ├─ E-Mail-Warteschlange (Tabelle notifications, wiederholbar)
 └─ optional Worker für Mähbahnplanung/Segmentierung
```

## Entscheidungen

| Thema | Entscheidung | Begründung |
|---|---|---|
| Framework | Next.js 15 App Router, TypeScript strikt | Vorgabe, SSR/SSG für SEO, API-Routen im selben Projekt |
| Karte | **MapLibre GL JS** | Rasterkacheln von basemap.at (EPSG:3857) direkt nutzbar, WebGL-Performance mobil, freie Lizenz (BSD). OpenLayers wäre bei Nicht-3857-Projektionen stärker, wird aber nicht benötigt: Österreich-Projektionen (31256, 3035) rechnen wir serverseitig/mit proj4. |
| Zeichnen | **Terra Draw** (+ MapLibre-Adapter) | Polygone, Rechtecke, Kreise, Freihand, Punktverschiebung, Snapping, Validierung; aktiv gepflegt; ersetzt das nicht mehr gepflegte mapbox-gl-draw. Ab Phase 2. |
| Geometrie | proj4 + polygon-clipping, Turf für Hilfsfunktionen | Flächen in **lokaler Transversaler Mercator-Projektion** um das Grundstück (Verzerrung vernachlässigbar). Web-Mercator-Flächen wären in Österreich ~2,3× zu groß. Vereinigung/Differenz verhindert Doppelzählung. Koordinaten werden auf 1 mm gerastert (Stabilität der Verschneidung). |
| Höhen | geotiff.js mit HTTP-Range auf BEV-COG | Kein eigener Höhendaten-Speicher nötig, nur wenige 100 KB je Abfrage |
| Steigung | Horn-Gradient (3×3) auf DGM 1 m | Standardverfahren; P95 und „maximal plausibel“ = P99 statt Einzelmaximum gegen Ausreißer |
| Datenbank | PostgreSQL + PostGIS (Supabase) | Vorgabe; EU-Hosting; GiST-Indizes für Karte aller Projekte |
| Zugriffsschutz | RLS auf allen Tabellen aktiv, Zugriff serverseitig | Keine Daten über öffentliche PostgREST-Schnittstelle; API-Schlüssel nie im Frontend |
| Preise | Cent-Integer, brutto; Preis-Tabellen unveränderlich (Trigger) | Keine Rundungsfehler; historische Angebote bleiben nachvollziehbar |
| Mandanten | `organization_id` überall, eine Organisation im MVP | White-Label später ohne Umbau |

## Module (Provider-Architektur)

Alle Schnittstellen in `src/lib/providers/types.ts`; jede Antwort enthält die Namensnennung (`attribution`) und – wo bekannt – den Datenstand.

| Schnittstelle | Implementierung jetzt | Ausfallverhalten |
|---|---|---|
| `GeocodingProvider` | `PhotonGeocodingProvider` | Hinweis, Karte manuell verschieben |
| `OrthophotoProvider` | `basemapProvider` | Umschalten auf Straßenkarte |
| `ParcelProvider` | `BevDkmWmsParcelProvider` | vollständig manuelles Einzeichnen |
| `BuildingProvider` | Phase 2 (DKM-Nutzungsflächen, OSM) | manuelles Einzeichnen |
| `ElevationProvider` | `BevAlsDtmProvider` | Kundenfragen zur Steigung, Qualität „unzureichend“ |
| `RoutingProvider` | `OsrmRoutingProvider` | Anfahrt „wird noch kalkuliert“, keine Luftlinie |
| `PricingEngine` | `src/lib/pricing/*` | – |
| `RecommendationEngine`, `SimulationEngine`, `ProductImportProvider`, `NotificationService` | Phase 3–5 | – |

Fehler eines Dienstes werden als `ProviderUnavailableError` → HTTP 503 mit klarer Meldung zurückgegeben (keine stillen Fehler, keine Ersatzwerte).

## Datenbankschema

Datei: `supabase/migrations/20261202000001_init.sql` (getestet auf PostgreSQL 16 + PostGIS 3).

- Organisation/Benutzer: `organizations`, `users` (Rollen admin, sales, technician, management, readonly)
- Regeln: `settings`, `pricing_rules`, `recommendation_rules` (Gewichte, Kapazitätsreserve, Risikoregeln als JSON)
- Produkte: `manufacturers`, `products` (Vertriebsmodus normal/bevorzugt/Abverkauf/nicht empfehlen/nicht verfügbar, Priorität, Abverkauf-bis, Freigabestatus),
  `product_specifications` (Schlüssel/Wert mit Status verified/unverified/**unknown**, `manually_maintained` schützt ROTH-Pflege vor Import),
  `product_sources` (URL, Abrufdatum, Markt, Qualität), `product_imports` (Diff zur manuellen Freigabe),
  `product_prices` und `installation_prices` (historisiert, Änderung per Trigger verboten), `accessories`, `product_accessories`
- Planung: `customers`, `projects`, `project_versions` (Kundenversion bleibt unverändert, Mitarbeiter erzeugen neue Versionen),
  `project_geometries`, `mowing_zones`, `obstacles`, `connection_corridors`, `elevation_analyses`, `simulations`, `recommendations` (mit Regel- und Eingabe-Snapshot)
- Vertrieb: `leads` (Idempotenzschlüssel gegen Mehrfacheinreichung, Kostenschätzung als Snapshot), `project_status_history` (automatisch per Trigger),
  `appointments`, `internal_notes`, `attachments`, `quotes` + `quote_items` (Texte und Preise eingefroren), `notifications` (Wiederholversuche), `audit_logs`
- Geodaten: `address_points` (BEV-Adressregister für eigene Adresssuche)

Rauchtest: `scripts/db-smoke-test.sql`.

## Sicherheit und Datenschutz (Grundsätze)

- Kunden ohne Konto; Planung bis zur Anfrage nur im Browser. Kontaktdaten erst beim Absenden.
- Keine Eigentümerdaten, keine Protokollierung von Adresseingaben.
- Server-Validierung mit zod, Rate-Limit je IP (derzeit im Speicher → für mehrere Instanzen auf Postgres/Redis umstellen).
- Uploads: privater Bucket, Typ-/Größenprüfung, EXIF-Entfernung, nur signierte Links mit Ablaufzeit.
- Admin unter `/admin`: Supabase Auth, rollenbasierte Prüfung serverseitig, Audit-Log für sicherheitsrelevante Änderungen.
- Rechtstexte als „Entwurf“ markiert bis zur juristischen Prüfung.
- `robots.txt` sperrt `/planer`, `/admin`, `/api`, `/projekt`; zusätzlich `noindex` auf diesen Seiten.
