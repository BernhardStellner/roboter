# ROTH Mähroboter-Gartenplaner

Digitale Planung, Auswahl, Kalkulation und Anfrage von Mähroboter-Installationen für **LET'S DOIT ROTH** (Eisen Roth Handels-GmbH, Waidhofen an der Thaya).
Zieldomain: https://roboter.roth-wt.com

- Architektur: [ARCHITECTURE.md](ARCHITECTURE.md)
- Datenquellen, Lizenzen, verifizierte Endpunkte: [DATA_SOURCES.md](DATA_SOURCES.md)
- Stand und Plan: [ROADMAP.md](ROADMAP.md)

## Grundprinzip (wie der ROTH-Biegekonfigurator)

- Der Kunde plant ohne Konto. Die Planung bleibt **nur im Browser** (localStorage).
- Beim Absenden wird im Browser ein PDF erzeugt und zusammen mit den Eckdaten per E-Mail an office@roth-wt.com geschickt. **Der Server speichert nichts** davon.
- Die Datenbank enthält nur Stammdaten für den kleinen Admin-Bereich: Produkte, Preise, Regeln, Einstellungen, Mitarbeiter-Logins, Logo.
- Hosting auf einem World4you vServer mit Docker (App, PostgreSQL/PostGIS, OSRM), Mails über World4you-SMTP.

## Stand

| Bereich | Status |
|---|---|
| Landingpage `/` mit ROTH-Logo | ✅ |
| Planer Schritt 1 Standort | ✅ Adresssuche, Luftbild/Karte, Grundstück aus Kataster, Bestätigung, manueller Modus |
| Planer Schritt 2 Hersteller | ✅ |
| Planer Schritt 3 Analyse | ✅ Gebäude, befestigte Flächen, Garten als Vorschlag aus dem Kataster; Steigung aus dem Geländemodell |
| Planer Schritt 4 Flächen | ✅ Zeichen-Editor (Zonen, Hindernisse, Durchgänge, Punkte, Messen, Snapping, Grenzkorrektur), Live-Kennzahlen |
| Empfehlung, Simulation, Kalkulation | ⏳ Phase 3/4 |
| Anfrage per E-Mail mit PDF | ⏳ Phase 5 |
| Admin (Produkte, Preise, Regeln, Logo-Upload) | ⏳ Phase 3/5 |
| API `/api/geocode`, `/api/parcels`, `/api/landuse`, `/api/elevation`, `/api/route` | ✅ live getestet |
| Kernlogik | ✅ 22 Unit-Tests |
| Datenbankschema (nur Stammdaten) | ✅ Migration, Seed, Rauchtest |

## Lokal starten

Voraussetzungen: Node.js 22, npm.

```bash
npm install --legacy-peer-deps
cp .env.example .env.local   # Standardwerte reichen für die Entwicklung
npm run dev                  # http://localhost:3000
npm test                     # Unit-Tests (Vitest)
npm run typecheck && npm run lint
```

Hinter einem Firmen-Proxy: Node nutzt `HTTPS_PROXY` nur mit `NODE_USE_ENV_PROXY=1`.

### Datenbank lokal (optional)

```bash
createdb roth
psql -d roth -f db/migrations/001_init.sql -f db/seed.sql -f scripts/db-smoke-test.sql
```

## Umgebungsvariablen

Siehe [.env.example](.env.example). Wichtig: Variablen ohne `NEXT_PUBLIC_` bleiben serverseitig; Passwörter und Schlüssel nie ins Frontend.

| Variable | Pflicht ab | Zweck |
|---|---|---|
| `NEXT_PUBLIC_SITE_URL` | Phase 1 | Canonical, Sitemap |
| `BEV_KATASTER_WMS_URL`, `BEV_ALS_BASE_URL`, `BEV_ALS_STICHTAG` | Phase 1 (Defaults vorhanden) | Geodaten BEV |
| `ROUTING_BASE_URL`, `GEOCODING_BASE_URL` | Phase 1 (Demo-Defaults) | Für Produktion eigene Instanzen |
| `DATA_DIR` | Produktion | Ordner (Docker-Volume) für Admin-Daten: Produktpflege, Preisregeln, Fotos, Logo |
| `SMTP_*`, `MAIL_FROM`, `MAIL_NOTIFY_TO` | Phase 5 | Anfrage-Mail mit PDF |
| `ADMIN_PASSWORD_HASH`, `ADMIN_SECRET` | Admin | Zugang zu `/admin`, erzeugen mit `node scripts/hash-password.mjs "Passwort"` |

## Admin-Bereich (`/admin`)

- Anmeldung mit einem Passwort (scrypt-Hash, signiertes Sitzungs-Cookie, 8 Stunden, max. 5 Versuche je 5 Minuten).
- **Produkte:** UVP, Installationspreis, Artikelnummer, aktiv, Verkaufsmodus, Priorität, Mähleistung (m²/h), Foto-Upload; eigene Modelle anlegen.
- **Preisregeln:** Installation (Minuten × Minutenpreis, Standard 150 × 1,50 €), Anfahrt (Kilometersatz, Mindestbetrag, Einsatzgebiet, Rundung, Aktion), Reserve (mind. 25 %).
- **Import / Export:** Preisliste als CSV für Excel herunterladen, geändert hochladen, Änderungen vor dem Übernehmen prüfen.
- **Logo** austauschen.
- Gespeichert wird als JSON und Bilddateien in `DATA_DIR`. Keine Datenbank, keine Kundendaten. Auf Vercel-Vorschauen ist das Dateisystem schreibgeschützt, dort lässt sich der Admin nur ansehen.

## Voraussichtliche externe Betriebskosten

Richtwerte laut öffentlichen Preisseiten der Anbieter (Stand meines Wissens, **vor Vertragsabschluss prüfen**). Geodaten (basemap.at, BEV) sind kostenlos.

| Posten | Bedarf | Richtwert |
|---|---|---|
| World4you vServer (Docker: App, Datenbank, OSRM) | Paket M empfohlen, OSRM für Österreich braucht einige GB RAM | ca. 27 EUR/Monat laut World4you-Preisseite, vor Bestellung prüfen |
| E-Mail | bestehendes World4you-Mailkonto per SMTP | 0 |
| Domain/DNS | Subdomain von roth-wt.com | 0 (bestehende Domain) |

## Lizenzen und Namensnennung

Kartendaten „Datenquelle: basemap.at“ (CC BY 4.0), Kataster und Höhendaten BEV (CC BY 4.0), © OpenStreetMap-Mitwirkende (ODbL).
Das ROTH-Logo wurde von ROTH bereitgestellt. Herstellerlogos und Produktbilder werden erst nach geklärter Freigabe eingebunden. Details in [DATA_SOURCES.md](DATA_SOURCES.md).

## Tests

```bash
npm test
```

Testdaten in `src/lib/__tests__` sind synthetisch (Rechtecke), keine echten Kundengrundstücke. Abgedeckt: Szenarien 1, 2, 4 und Teile von 8 aus den Abnahmekriterien,
Fahrtkosten-Beispiel (28 km → 33,60 EUR), Kostenschätzung (2.081,60 EUR), USt-Aufteilung, Steigung auf geneigter Ebene.
