# Betrieb auf dem World4you vServer

Voraussetzung: vServer mit Docker und Docker Compose. Die DNS-Einträge (A und AAAA) für `roboter.roth-wt.com` zeigen auf die IP des Servers, und die Ports 80 und 443 sind offen.

## Erstinstallation

```sh
git clone https://github.com/BernhardStellner/roboter.git && cd roboter
cp .env.example .env
node scripts/hash-password.mjs "EinLangesPasswort"   # Ausgabe in .env eintragen
nano .env                                             # SMTP-Zugang (World4you-Mailkonto) eintragen
docker compose up -d --build
```

Caddy holt das HTTPS-Zertifikat automatisch. Danach ist der Admin-Bereich unter `https://roboter.roth-wt.com/admin` erreichbar.

## Update

```sh
git pull && docker compose up -d --build
```

## Daten und Sicherung

- Im Volume `roth-data` (`/data` im Container) liegen nur die Admin-Daten: Produktpflege, Preisregeln, Fotos und Logo. Es gibt keine Kundendaten, denn Anfragen gehen nur als E-Mail mit PDF an ROTH.
- Sicherung: `docker run --rm -v roboter_roth-data:/data -v "$PWD":/b alpine tar czf /b/roth-data-$(date +%F).tgz -C /data .`

## Hinweise

- Routing (Anfahrt) und Adresssuche nutzen standardmäßig öffentliche Demo-Dienste (`ROUTING_BASE_URL`, `GEOCODING_BASE_URL`). Für den Dauerbetrieb gelten deren Nutzungsbedingungen. Eine eigene OSRM-Instanz für Österreich braucht einige GB RAM, siehe README.
- Logs: `docker compose logs -f app`
