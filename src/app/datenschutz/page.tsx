import type { Metadata } from "next";
import Link from "next/link";
import SiteFooter from "@/components/legal/SiteFooter";
import { COMPANY } from "@/lib/config/company";

export const metadata: Metadata = { title: "Datenschutzerklärung", robots: { index: false } };

/** Dienste, die der Browser beim Planen direkt aufruft (Stand 2026-12-03, im Code geprüft) */
const SERVICES: [string, string, string, string][] = [
  ["basemap.at (Stadt Wien, Server mapsneu.wien.gv.at, Österreich)", "Luftbild und Hintergrundkarte", "Kartenausschnitt", "Art. 6 Abs. 1 lit. f DSGVO"],
  ["BEV – Bundesamt für Eich- und Vermessungswesen (data.bev.gv.at, Österreich)", "Grundstücksgrenzen, Gebäude, Nutzungen und Geländehöhen", "Koordinaten des Kartenausschnitts", "Art. 6 Abs. 1 lit. f DSGVO"],
  ["Photon (komoot GmbH, Deutschland), Daten von OpenStreetMap", "Adresssuche", "eingegebene Adresse bzw. Suchbegriff", "Art. 6 Abs. 1 lit. f DSGVO"],
  ["OSRM-Demoserver (Project OSRM, Deutschland), Daten von OpenStreetMap", "Straßenentfernung für die Anfahrtskosten", "Koordinate des Gartens und unseres Geschäfts", "Art. 6 Abs. 1 lit. f DSGVO"],
  ["formsubmit.co (Devro Labs, USA)", "Zustellung Ihrer Anfrage samt PDF per E-Mail an uns", "Name, E-Mail, Telefon, Adresse, Nachricht, Planung (PDF)", "Art. 6 Abs. 1 lit. a und b, Art. 49 Abs. 1 lit. a DSGVO"],
];

export default function Page() {
  return (
    <>
      <main className="mx-auto max-w-3xl space-y-4 px-4 py-12 text-sm leading-relaxed">
        <Link href="/" className="text-brand underline">
          ← Zur Startseite
        </Link>
        <p className="rounded-lg bg-yellow-100 p-3">Hinweis: Dieser Text ist ein Entwurf und muss vor dem Livegang rechtlich geprüft werden.</p>
        <h1 className="text-3xl font-bold">Datenschutzerklärung</h1>
        <p>Diese Erklärung gilt für den Mähroboter-Gartenplaner unter roboter.roth-wt.com.</p>

        <h2 className="pt-2 text-lg font-bold">Verantwortlich</h2>
        <p>
          {COMPANY.legalName} ({COMPANY.brand}), {COMPANY.street}, {COMPANY.postcode} {COMPANY.city}, {COMPANY.country}, E-Mail{" "}
          <a className="underline" href={`mailto:${COMPANY.email}`}>
            {COMPANY.email}
          </a>
          . Weitere Angaben im{" "}
          <Link className="underline" href="/impressum">
            Impressum
          </Link>
          .
        </p>

        <h2 className="pt-2 text-lg font-bold">Keine Speicherung Ihrer Planung bei uns</h2>
        <p>
          Ihre Planung (Adresse, Grundstück, eingezeichnete Flächen, Auswahl) wird nur in Ihrem Browser im lokalen Speicher (localStorage) abgelegt, damit sie beim Neuladen erhalten bleibt. Sie verlässt Ihr
          Gerät nur, wenn Sie eine Anfrage absenden. Mit „Neu planen“ oder durch Löschen der Websitedaten im Browser entfernen Sie sie. Auf unserem Webserver speichern wir keine Planungen und keine
          Kundendaten. Wir setzen keine Cookies, keine Analyse- und keine Werbedienste ein.
        </p>

        <h2 className="pt-2 text-lg font-bold">Hosting und Server-Protokolle</h2>
        <p>
          Die Website liegt bei World4You Internet Services GmbH (Linz, Österreich). Beim Aufruf verarbeitet der Webserver technisch notwendige Daten (IP-Adresse, Zeitpunkt, aufgerufene Datei,
          Browserkennung) in Protokolldateien, um die Website auszuliefern und vor Angriffen zu schützen. Rechtsgrundlage ist unser berechtigtes Interesse an einem sicheren Betrieb (Art. 6 Abs. 1 lit. f
          DSGVO). Die Speicherdauer richtet sich nach den Einstellungen des Hosters.
        </p>

        <h2 className="pt-2 text-lg font-bold">Anfrage für ein individuelles Angebot</h2>
        <p>
          Wenn Sie die Anfrage absenden, werden Ihre Angaben (Name, E-Mail, Telefon, Installationsadresse, Nachricht) und das PDF Ihrer Planung über den Dienst formsubmit.co per E-Mail an{" "}
          {COMPANY.inquiryEmail} übermittelt. formsubmit.co sitzt in den USA. Für die USA besteht nur für zertifizierte Unternehmen ein Angemessenheitsbeschluss; die Übermittlung erfolgt daher auf Grundlage
          Ihrer ausdrücklichen Einwilligung (Art. 49 Abs. 1 lit. a DSGVO), die Sie mit dem Häkchen im Formular erteilen. Dabei besteht das Risiko, dass US-Behörden auf die Daten zugreifen und Ihnen
          weniger Rechtsbehelfe zustehen als in der EU.
        </p>
        <p>
          Wir verwenden die Daten nur, um Ihre Anfrage zu bearbeiten und Ihnen ein Angebot zu erstellen (Art. 6 Abs. 1 lit. a und b DSGVO). Die E-Mail mit Ihrer Anfrage löschen wir, wenn sie dafür nicht mehr
          benötigt wird, spätestens nach 3 Jahren, sofern kein Auftrag entsteht und keine gesetzlichen Aufbewahrungspflichten bestehen. Die Angaben sind freiwillig; ohne sie können wir die Anfrage aber
          nicht beantworten.
        </p>

        <h2 className="pt-2 text-lg font-bold">Karten, Geodaten und Adresssuche</h2>
        <p>
          Für Karte, Analyse und Anfahrtsberechnung ruft Ihr Browser die folgenden Dienste direkt auf. Dabei erhalten diese technisch bedingt Ihre IP-Adresse und die genannten Daten. Wir nutzen sie, weil
          der Planer sonst nicht funktioniert (berechtigtes Interesse, Art. 6 Abs. 1 lit. f DSGVO).
        </p>
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="border-b">
                <th className="py-1 pr-3">Dienst</th>
                <th className="py-1 pr-3">Zweck</th>
                <th className="py-1 pr-3">Daten</th>
                <th className="py-1">Rechtsgrundlage</th>
              </tr>
            </thead>
            <tbody>
              {SERVICES.map(([a, b, c, d]) => (
                <tr key={a} className="border-b border-black/5 align-top">
                  <td className="py-1 pr-3">{a}</td>
                  <td className="py-1 pr-3">{b}</td>
                  <td className="py-1 pr-3">{c}</td>
                  <td className="py-1">{d}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p>
          Links zu Netzbetreibern (A1, Magenta, Drei) und zum Breitbandatlas öffnen deren Seiten erst, wenn Sie darauf klicken. Dort gelten deren Datenschutzerklärungen. Quellen und Lizenzen der
          Geodaten finden Sie im{" "}
          <Link className="underline" href="/impressum#quellen">
            Impressum
          </Link>
          .
        </p>

        <h2 className="pt-2 text-lg font-bold">Ihre Rechte</h2>
        <p>
          Sie haben das Recht auf Auskunft, Berichtigung, Löschung, Einschränkung der Verarbeitung, Datenübertragbarkeit und Widerspruch. Eine Einwilligung können Sie jederzeit mit Wirkung für die Zukunft
          widerrufen, etwa per E-Mail an {COMPANY.email}. Beschwerden können Sie an die Österreichische Datenschutzbehörde richten (Barichgasse 40–42, 1030 Wien,{" "}
          <a className="underline" href="https://www.dsb.gv.at" target="_blank" rel="noopener noreferrer">
            www.dsb.gv.at
          </a>
          ).
        </p>
        <p className="text-anthracite-light">Stand: Dezember 2026</p>
      </main>
      <SiteFooter />
    </>
  );
}
