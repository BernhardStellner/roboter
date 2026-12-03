# ROTH Mähroboter-Gartenplaner

Digitale Planung, Auswahl, Kalkulation und Anfrage von Mähroboter-Installationen für **LET'S DOIT ROTH** (Eisen Roth Handels-GmbH, Waidhofen an der Thaya).
Zieldomain: https://roboter.roth-wt.com

- Architektur: [ARCHITECTURE.md](ARCHITECTURE.md)
- Datenquellen, Lizenzen, verifizierte Endpunkte: [DATA_SOURCES.md](DATA_SOURCES.md)
- Stand und Plan: [ROADMAP.md](ROADMAP.md)

## Grundprinzip (wie der ROTH-Biegekonfigurator)

- Der Kunde plant ohne Konto. Die Planung bleibt **nur im Browser** (localStorage).
- Beim Absenden wird im Browser ein PDF erzeugt und mit den Eckdaten über **formsubmit.co** per E-Mail an **garten@roth-wt.com** geschickt, genau wie beim Biegekonfigurator. Kein SMTP, **nichts wird gespeichert**.
- Die Seite ist eine **statische Website** auf dem World4you-Webspace (FTP). Kein Node-Server, kein vServer, keine Datenbank.
- Karte, Kataster, Geländehöhen, Adresssuche und Anfahrt ruft der Browser direkt bei den offenen Diensten ab (alle erlauben das, geprüft 2026-12-02).
- Der Admin-Bereich ist ein kleines PHP-Skript (`/admin-api/`), das nur Produktpflege, Preisregeln, Fotos und Logo als Dateien in `/daten/` ablegt.

## Stand

| Bereich | Status |
|---|---|
| Planer: Standort, Flächen, Analyse, Hersteller, Empfehlung, Anfrage | ✅ |
| Anfrage mit PDF an garten@roth-wt.com (formsubmit.co) | ✅ |
| Admin: Produkte, Preise, Steigung, Mähleistung, Fotos, Preisregeln, CSV, Logo | ✅ (PHP) |
| Analyse: Steigung (robust, vom Kunden korrigierbar), 3D-Geländemodell zum Einblenden (BEV ALS DTM, CC BY 4.0, Kacheln im Browser erzeugt) | ✅ |
| Statischer Export für FTP | ✅ `npm run build` → Ordner `out/` |

## Auf World4you hochladen (FTP)

1. `npm install --legacy-peer-deps` und `npm run build`. Ergebnis: Ordner **`out/`**.
2. Per FTP den **Inhalt** von `out/` in das Verzeichnis der Subdomain `roboter.roth-wt.com` hochladen, inklusive der versteckten Datei `.htaccess`.
3. Im selben Verzeichnis einen Ordner **`daten`** anlegen (beschreibbar für PHP, meist automatisch). Darin eine **leere Datei `EINRICHTEN`** anlegen.
4. `https://roboter.roth-wt.com/admin/` öffnen und das Admin-Passwort festlegen. Die Datei `EINRICHTEN` wird danach automatisch gelöscht.
5. Einmal eine Testanfrage absenden. formsubmit.co schickt beim ersten Mal eine **Bestätigungsmail an garten@roth-wt.com**. Den Link darin anklicken, erst danach kommen die Anfragen an.

Bei späteren Updates nur den Inhalt von `out/` erneut hochladen (als ein Paket: `cd out && zip -r ../roboter-update.zip .`; enthält keinen `daten`-Ordner). Den Ordner **`daten/` nie überschreiben oder löschen**, dort liegen Preise, Fotos, Logo und das Admin-Passwort.
Passwort vergessen: per FTP `daten/zugang.php` löschen, `daten/EINRICHTEN` anlegen, Schritt 4 wiederholen.

Voraussetzung am Webspace: PHP 8 (Standard bei World4you), HTTPS-Zertifikat für die Subdomain.

## Lokal starten

Voraussetzungen: Node.js 22, npm; für den Admin lokal zusätzlich PHP 8.

```bash
npm install --legacy-peer-deps
npm run dev                  # http://localhost:3000 (Planer; Admin braucht PHP)
npm run build && php -S localhost:8080 -t out   # wie am Webspace, inkl. Admin
npm test                     # Unit-Tests (Vitest)
npm run typecheck && npm run lint
```

## Admin-Bereich (`/admin/`)

- Anmeldung mit einem Passwort (PBKDF2-Hash, Sitzungs-Cookie, max. 5 Fehlversuche je 15 Minuten, Schutz gegen fremde Seiten).
- **Produkte:** UVP, Installationspreis, Artikelnummer, aktiv, Verkaufsmodus, Priorität, Steigung, Mähleistung (m²/h), Foto-Upload; eigene Modelle anlegen, Modelle löschen und wiederherstellen.
- **Preisregeln:** Installation (Minuten × Minutenpreis, Standard 150 × 1,50 €), Anfahrt (Kilometersatz, Mindestbetrag, Einsatzgebiet, Rundung, Aktion), Reserve (mind. 25 %).
- **Import / Export:** Preisliste als CSV für Excel herunterladen, geändert hochladen, Änderungen vor dem Übernehmen prüfen.
- **Logo** austauschen.
- Gespeichert wird nur in `/daten/` (JSON und Bilder). Keine Datenbank, keine Kundendaten.

## Betriebskosten

| Posten | Bedarf | Kosten |
|---|---|---|
| World4you-Webspace mit PHP | bestehendes Paket von roth-wt.com | 0 zusätzlich |
| Mailversand | formsubmit.co (wie Biegekonfigurator) | 0 |
| Domain/DNS | Subdomain von roth-wt.com | 0 |

Hinweis: Adresssuche (Photon) und Anfahrtsberechnung (OSRM-Demo) sind kostenlose öffentliche Dienste ohne Verfügbarkeitszusage. Fällt einer aus, zeigt der Planer das an (Karte manuell verschieben bzw. „Anfahrt wird noch kalkuliert“).

## Lizenzen und Namensnennung

Kartendaten „Datenquelle: basemap.at“ (CC BY 4.0), Kataster und Höhendaten BEV (CC BY 4.0), © OpenStreetMap-Mitwirkende (ODbL).
Das ROTH-Logo wurde von ROTH bereitgestellt. Herstellerlogos und Produktbilder werden erst nach geklärter Freigabe eingebunden. Details in [DATA_SOURCES.md](DATA_SOURCES.md).

## Tests

```bash
npm test
```

Testdaten in `src/lib/__tests__` sind synthetisch (Rechtecke), keine echten Kundengrundstücke. Abgedeckt: Szenarien 1, 2, 4 und Teile von 8 aus den Abnahmekriterien,
Fahrtkosten-Beispiel (28 km → 33,60 EUR), Kostenschätzung (2.081,60 EUR), USt-Aufteilung, Steigung auf geneigter Ebene.

## Impressum, Datenschutz, Quellen

- `/impressum` zeigt die fixen Firmendaten aus `src/lib/config/company.ts` und die im Admin (Reiter „Impressum“) gepflegten Angaben wie Firmenbuch, UID und Kammer. Leere Felder erscheinen rot als „bitte ergänzen“. Gespeichert wird in `/daten/einstellungen.json` unter `legal`.
- `/datenschutz` beschreibt genau, was der Planer tut: keine Speicherung am Server, localStorage im Browser, Versand über formsubmit.co (USA, mit ausdrücklicher Einwilligung) und die direkt aufgerufenen Geodienste.
- Die Datenquellen und Lizenzen (basemap.at, BEV, OpenStreetMap) stehen in `src/lib/config/legal.ts`. Sie erscheinen im Footer, im Impressum, im Planer und im PDF.
- Beide Texte sind Entwürfe und müssen vor dem Livegang rechtlich geprüft werden.
