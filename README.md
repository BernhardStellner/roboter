# ROTH Mähroboter-Gartenplaner

Digitale Planung, Auswahl, Kalkulation und Anfrage von Mähroboter-Installationen für **LET'S DOIT ROTH** (Eisen Roth Handels-GmbH, Waidhofen an der Thaya).
Zieldomain: https://roboter.roth-wt.com

- Architektur: [ARCHITECTURE.md](ARCHITECTURE.md)
- Datenquellen, Lizenzen, verifizierte Endpunkte: [DATA_SOURCES.md](DATA_SOURCES.md)
- Stand und Plan: [ROADMAP.md](ROADMAP.md)

## Was funktioniert (Phase 1)

| Bereich | Status |
|---|---|
| Landingpage `/` | ✅ fertig (SEO, FAQ, strukturierte Daten) |
| Planer `/planer`, Schritt 1 Standort | ✅ Adresssuche, Luftbild/Karte, Grundstück aus Kataster, Fläche, Bestätigung, manueller Modus |
| Planer Schritt 2 Hersteller | ✅ |
| Planer Schritte 3–6 | ⏳ Platzhalter (Phase 2–5) |
| API `/api/geocode`, `/api/parcels`, `/api/elevation`, `/api/route` | ✅ live getestet |
| Flächen-, Preis-, Steigungslogik | ✅ 18 Unit-Tests |
| Datenbankschema (PostGIS) | ✅ Migration + Seed + Rauchtest |
| Admin, Leads, E-Mail, PDF | ⏳ Phase 5 |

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

### Datenbank lokal (optional in Phase 1)

```bash
createdb roth
psql -d roth -f supabase/migrations/20261202000001_init.sql -f supabase/seed.sql -f scripts/db-smoke-test.sql
```

## Umgebungsvariablen

Siehe [.env.example](.env.example). Wichtig: Schlüssel ohne `NEXT_PUBLIC_` bleiben serverseitig; `SUPABASE_SERVICE_ROLE_KEY` nie ins Frontend.

| Variable | Pflicht ab | Zweck |
|---|---|---|
| `NEXT_PUBLIC_SITE_URL` | Phase 1 | Canonical, Sitemap |
| `BEV_KATASTER_WMS_URL`, `BEV_ALS_DTM_BASE_URL`, `BEV_ALS_DTM_STICHTAG` | Phase 1 (Defaults vorhanden) | Geodaten BEV |
| `ROUTING_BASE_URL`, `GEOCODING_BASE_URL` | Phase 1 (Demo-Defaults) | Für Produktion eigene Instanzen |
| `DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` | Phase 3/5 | Datenbank, Speicher, Login |
| `SMTP_*`, `MAIL_FROM`, `MAIL_NOTIFY_TO` | Phase 5 | E-Mails |
| `APP_SECRET` | Phase 5 | Signierte Links, IP-Hashing |
| `CAPTCHA_*` | Phase 5 (optional) | Spam-Schutz |

## Voraussichtliche externe Betriebskosten

Richtwerte laut öffentlichen Preisseiten der Anbieter (Stand meines Wissens, **vor Vertragsabschluss prüfen**). Geodaten (basemap.at, BEV) sind kostenlos.

| Posten | Bedarf | Richtwert |
|---|---|---|
| Hosting Vercel | Pro-Plan für kommerzielle Nutzung | ca. 20 USD je Mitglied/Monat |
| Supabase (Postgres, Storage, Auth, EU) | Pro-Plan empfohlen (Backups, kein Pausieren) | ca. 25 USD/Monat |
| Routing-Server (OSRM, Österreich) | kleiner Linux-Server, ca. 4–8 GB RAM | ca. 10–30 EUR/Monat |
| Transaktions-E-Mail | wenige hundert Mails/Monat | oft im Gratis-Kontingent bzw. bis ca. 15 EUR/Monat; alternativ bestehender SMTP-Server von ROTH: 0 |
| Domain/DNS | Subdomain von roth-wt.com | 0 (bestehende Domain) |
| Captcha (optional) | DSGVO-konformer Anbieter | 0–20 EUR/Monat |

## Lizenzen und Namensnennung

Kartendaten „Datenquelle: basemap.at“ (CC BY 4.0), Kataster und Höhendaten BEV (CC BY 4.0), © OpenStreetMap-Mitwirkende (ODbL).
Herstellerlogos und Produktbilder werden erst nach geklärter Freigabe eingebunden. Details in [DATA_SOURCES.md](DATA_SOURCES.md).

## Tests

```bash
npm test
```

Testdaten in `src/lib/__tests__` sind synthetisch (Rechtecke), keine echten Kundengrundstücke. Abgedeckt: Szenarien 1, 2, 4 und Teile von 8 aus den Abnahmekriterien,
Fahrtkosten-Beispiel (28 km → 33,60 EUR), Kostenschätzung (2.081,60 EUR), USt-Aufteilung, Steigung auf geneigter Ebene.
