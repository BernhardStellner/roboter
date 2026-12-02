# Roadmap – ROTH Mähroboter-Gartenplaner

Legende: ✅ fertig und getestet · 🟡 teilweise · ⏳ offen · 🔑 braucht Zugangsdaten/Entscheidung

## Phase 1 – Grundlagen (Stand 02.12.2026)

- ✅ Entwicklungsumgebung analysiert (kein bestehendes Repository vorhanden)
- ✅ Geodatenquellen recherchiert und praktisch getestet → `DATA_SOURCES.md`
- ✅ Architektur festgelegt → `ARCHITECTURE.md`
- ✅ Datenbankschema + Migration + Seed, getestet auf PostgreSQL 16/PostGIS 3 (Rauchtest grün)
- ✅ Landingpage (H1, Subheadline, CTA laut Vorgabe, Ablauf, Vorteile, FAQ, strukturierte Daten, robots/sitemap)
- ✅ Kartenintegration: Luftbild/Karte umschaltbar, Adresssuche mit Autocomplete, Standortbestimmung,
  Grundstück per Antippen aus dem Kataster (mehrere wählbar), Flächenanzeige, Bestätigung, manueller Modus
- ✅ Planer-Rahmen: Fortschrittsanzeige, Rückgängig/Wiederherstellen, Zwischenspeicherung im Browser, Bottom Sheet mobil
- ✅ Schritt 2 Herstellerpräferenz (Mehrfachauswahl, „Keine Präferenz“)
- ✅ Kernlogik mit Tests: Flächen (Überlappung, Hindernisse), Anfahrtskosten, Kostenschätzung, Steigung
- ✅ API: Adresssuche, Grundstück, Höhen/Steigung, Anfahrt – live gegen die echten Dienste getestet
- ✅ Git-Repository https://github.com/BernhardStellner/roboter, Phase 1 auf main

## Umbau nach Vorgaben vom 02.12.2026

- ✅ Keine Kunden- und Projektdaten speichern; Anfrage als Mail mit PDF (Muster Biegekonfigurator)
- ✅ Datenbank auf Stammdaten verschlankt (`db/`), kein Supabase, kein Vercel
- ✅ Hosting-Ziel World4you vServer mit Docker
- ✅ ROTH-Logo eingebunden (austauschbar über `/brand/logo`), CI-Farben Petrol/Orange

## Phase 2 – Gartenplanung

- ✅ Polygoneditor mit Terra Draw: Mähzonen (benannt, farbig), alle Hindernisarten, Vieleck/Rechteck/Kreis/Freihand, Punkte verschieben, kopieren, löschen
- ✅ Snapping an Grundstücks-, Hindernis- und Zonengrenzen
- ✅ Grundstücksgrenzen manuell korrigieren (Kennzeichnung „korrigiert“)
- ✅ Messwerkzeug, Durchgänge mit Breite, Lade-/Strom-/RTK-Punkte
- ✅ Vorschläge aus DKM-Nutzungsflächen (Gebäude → Hindernis, befestigte Flächen → nicht mähen, Garten → Mähfläche), als „Vorschlag“ markiert, einzeln oder gesammelt übernehmen
- ✅ Geländekennzahlen (Durchschnitt, P95, steilste Stellen, Klassenanteile, Datenqualität)
- ✅ Live-Kennzahlen (Netto-Mähfläche, je Zone, Umfang, Kabellänge, Durchgänge)
- ⏳ Engstellen-Erkennung, OSM-Gebäude als zweite Quelle
- ⏳ Steigungs-Heatmap auf der Karte

## Phase 3 – Produkt und Technik

- ⏳ Produktdatenbank befüllen: nur reale Modelle aus offiziellen Herstellerquellen, mit Quelle und Abrufdatum; unbekannte Werte = „unbekannt“
- ⏳ Import (CSV/Excel) mit Validierung, Diff und manueller Freigabe; ROTH-gepflegte Felder geschützt
- ⏳ Steigungsanalyse je Zone (Maskierung), Rand- und Korridorsteigung, Heatmap-Overlay, Datenqualität aus BEV-Aktualitätsstand
- ⏳ Empfehlungslogik Stufe A–D (deterministisch, Tests für Abverkauf ≠ Eignung), Risikoklassifizierung Grün/Gelb/Rot
- ⏳ Zusatzfragen (Bäume, Mauern, Strom, Zeitfenster, Kinder/Haustiere), Foto-Upload
- ⏳ Admin-Bereich (Login, Produkte, Preise, Regeln, Logo-Upload, CSV/Excel-Import)

## Phase 4 – Simulation und Kalkulation

- ⏳ Mähbahnen (systematisch, parallel, zonenbasiert) und Zufallsnavigation als Animation, Steuerung 1×/5×/20×/100×
- ⏳ Zeitmodell mit Bandbreiten, Ladezyklen
- ⏳ Installationspreise je Modell, Zubehör, Gesamtkalkulation aus DB-Regeln
- ⏳ Produktiv-Routing: OSRM-Container mit Österreich-Daten auf dem vServer

## Phase 5 – Anfrage

- ⏳ Anfrageformular mit Einwilligung, Anfragenummer im Browser
- ⏳ PDF im Browser (Plan, Kennzahlen, Empfehlung, Kostenschätzung)
- ⏳ `/api/anfrage`: Mail mit Datentabelle und PDF an office@roth-wt.com über World4you-SMTP, nichts wird gespeichert 🔑 SMTP-Zugang
- ⏳ Erfolgsseite mit „PDF für meine Unterlagen“, bei Fehler PDF speichern und Mailprogramm öffnen
- ❓ Kopie an den Kunden (derzeit nein)

## Phase 6 – Produktivsetzung

- ⏳ E2E-Tests (Playwright) für die 12 Abnahmeszenarien
- ⏳ Sicherheitsprüfung, Performance, Mobile-Tests
- ⏳ Docker Compose (app, db, osrm), Backups, Deployment-Anleitung
- 🔑 World4you vServer bestellen, Domain roboter.roth-wt.com (DNS-Eintrag)
- 🔑 Rechtstexte (Datenschutz, Impressum, Einwilligung) juristisch prüfen lassen
- 🔑 Freigaben für Herstellerlogos/Produktbilder

## Bekannte Einschränkungen

- Photon-Adresssuche kann gleichnamige Straßen in Nachbarorten zuerst liefern (siehe DATA_SOURCES.md). Abhilfe: BEV-Adressregister importieren.
- Rate-Limit pro Server-Instanz im Speicher (ausreichend für einen vServer).
- Der Editor bearbeitet nur den Außenring eines Polygons (Terra Draw kennt keine Löcher).
- Geländekennzahlen gelten derzeit für den Grundstücksausschnitt, nicht je Mähzone.
