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
- 🔑 Git-Repository (GitHub) hinterlegen, dann erster Push/PR

## Phase 2 – Gartenplanung

- ⏳ Polygoneditor mit Terra Draw: Mähzonen (benannt, farbig), alle Hindernisarten, Rechteck/Kreis/Freihand, Punkte verschieben, kopieren, löschen
- ⏳ Snapping an Grundstücks- und Gebäudegrenzen
- ⏳ Grundstücksgrenzen manuell korrigieren
- ⏳ Messwerkzeug (Entfernung, Durchgangsbreite), Engstellen-Erkennung
- ⏳ Gebäude-Vorschläge aus DKM-Nutzungsflächen (`DKM_NFL`, Nutzungscodes nach BEV-Zeichenschlüssel zuordnen) und OSM, als „Vorschlag“ markiert
- ⏳ Live-Kennzahlen im Panel (Netto-Mähfläche, je Zone, Umfang, Kabellänge, Korridore)
- ⏳ Rate-Limit auf gemeinsamen Speicher umstellen

## Phase 3 – Produkt und Technik

- ⏳ Produktdatenbank befüllen: nur reale Modelle aus offiziellen Herstellerquellen, mit Quelle und Abrufdatum; unbekannte Werte = „unbekannt“
- ⏳ Import (CSV/Excel) mit Validierung, Diff und manueller Freigabe; ROTH-gepflegte Felder geschützt
- ⏳ Steigungsanalyse je Zone (Maskierung), Rand- und Korridorsteigung, Heatmap-Overlay, Datenqualität aus BEV-Aktualitätsstand
- ⏳ Empfehlungslogik Stufe A–D (deterministisch, Tests für Abverkauf ≠ Eignung), Risikoklassifizierung Grün/Gelb/Rot
- ⏳ Zusatzfragen (Bäume, Mauern, Strom, Zeitfenster, Kinder/Haustiere), Foto-Upload
- 🔑 Supabase-Projekt (EU) – Freigabe durch Bernhard

## Phase 4 – Simulation und Kalkulation

- ⏳ Mähbahnen (systematisch, parallel, zonenbasiert) und Zufallsnavigation als Animation, Steuerung 1×/5×/20×/100×
- ⏳ Zeitmodell mit Bandbreiten, Ladezyklen
- ⏳ Installationspreise je Modell, Zubehör, Gesamtkalkulation aus DB-Regeln
- 🔑 Produktiv-Routing: eigene OSRM-Instanz (Server nötig) oder Vertragsdienst

## Phase 5 – Vertrieb

- ⏳ Anfrageformular, Lead mit Projekt-ID, Idempotenz, Einwilligung
- ⏳ E-Mail an office@roth-wt.com und Kundenbestätigung (Warteschlange mit Wiederholung) 🔑 SMTP/Mail-Dienst
- ⏳ PDF-Zusammenfassung (auch ohne Kontaktdaten), Angebots-PDF
- ⏳ /admin: Login, Kanban, Detailansicht, Versionshistorie, Angebote, Karte aller Projekte, Management-Kennzahlen, Exporte
- ⏳ Verwaltungsbereiche (Produkte, Preise, Regeln, Texte, Mitarbeiter, Geodatenprovider …)

## Phase 6 – Produktivsetzung

- ⏳ E2E-Tests (Playwright) für die 12 Abnahmeszenarien
- ⏳ Sicherheitsprüfung, Datenschutzfunktionen (Löschfristen-Job), Performance, Mobile-Tests
- 🔑 Vercel-Projekt (Region fra1), Domain roboter.roth-wt.com (DNS-Eintrag beim Domain-Verwalter)
- 🔑 Rechtstexte (Datenschutz, Impressum, Einwilligung) juristisch prüfen lassen
- 🔑 CI-Vorgaben/Logo von LET'S DOIT ROTH, Freigaben für Herstellerlogos/Produktbilder

## Bekannte Einschränkungen

- Photon-Adresssuche kann gleichnamige Straßen in Nachbarorten zuerst liefern (siehe DATA_SOURCES.md). Abhilfe: BEV-Adressregister importieren.
- Rate-Limit derzeit pro Server-Instanz im Speicher.
- Farbwerte sind Platzhalter bis zum Abgleich mit dem ROTH-CI.
