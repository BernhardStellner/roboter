import type { Metadata } from "next";
import { COMPANY } from "@/lib/config/company";

export const metadata: Metadata = { title: "Datenschutzerklärung (Entwurf)", robots: { index: false } };

const SERVICES: [string, string, string][] = [
  ["formsubmit.co (Devro Labs, USA)", "Weiterleitung Ihrer Anfrage samt PDF per E-Mail an uns", "Name, E-Mail, Telefon, Adresse, Nachricht, Planung (PDF)"],
  ["BEV – Bundesamt für Eich- und Vermessungswesen (Wien)", "Grundstücksgrenzen (Kataster) und Geländehöhen (ALS)", "Kartenausschnitt / Koordinaten des Gartens"],
  ["basemap.at (Stadt Wien u. a.)", "Hintergrundkarte und Luftbild", "Kartenausschnitt"],
  ["Photon (komoot, Deutschland)", "Adresssuche", "eingegebene Adresse"],
  ["OSRM-Demo (Project OSRM)", "Berechnung der Anfahrtsstrecke für die Kostenschätzung", "Koordinate des Gartens"],
];

export default function Page() {
  return (
    <main className="mx-auto max-w-3xl space-y-4 px-4 py-12 text-sm leading-relaxed">
      <p className="rounded-lg bg-yellow-100 p-3">
        ENTWURF – dieser Text ist noch nicht juristisch geprüft und wird vor Livegang durch die Rechtsberatung von LET&apos;S DOIT ROTH geprüft bzw. ersetzt.
      </p>
      <h1 className="text-3xl font-bold">Datenschutzerklärung</h1>
      <h2 className="pt-2 text-lg font-bold">Verantwortlich</h2>
      <p>
        {COMPANY.legalName} ({COMPANY.brand}), {COMPANY.street}, {COMPANY.postcode} {COMPANY.city}, {COMPANY.country}, E-Mail{" "}
        <a className="underline" href={`mailto:${COMPANY.email}`}>
          {COMPANY.email}
        </a>
      </p>
      <h2 className="pt-2 text-lg font-bold">Keine Speicherung Ihrer Planung</h2>
      <p>
        Ihre Planung (eingezeichnete Flächen, Hindernisse, Auswahl) bleibt ausschließlich in Ihrem Browser (lokaler Speicher) und kann dort jederzeit mit „Neu planen“ gelöscht werden. Auf unserem Webserver
        werden keine Planungen und keine Kundendaten gespeichert.
      </p>
      <h2 className="pt-2 text-lg font-bold">Anfrage</h2>
      <p>
        Wenn Sie eine Anfrage absenden, werden Ihre Angaben und das PDF Ihrer Planung über den Dienst formsubmit.co per E-Mail an {COMPANY.inquiryEmail} übermittelt. Rechtsgrundlage ist Ihre Einwilligung bzw.
        die Durchführung vorvertraglicher Maßnahmen (Art. 6 Abs. 1 lit. a und b DSGVO). Wir verwenden die Daten nur zur Bearbeitung Ihrer Anfrage und löschen sie, wenn sie dafür nicht mehr benötigt werden und
        keine gesetzlichen Aufbewahrungspflichten bestehen.
      </p>
      <h2 className="pt-2 text-lg font-bold">Eingebundene Dienste</h2>
      <p>Für Karte, Analyse und Versand ruft Ihr Browser folgende Dienste direkt auf. Dabei wird technisch bedingt Ihre IP-Adresse übertragen.</p>
      <div className="overflow-x-auto">
        <table className="w-full text-left">
          <thead>
            <tr className="border-b">
              <th className="py-1 pr-3">Dienst</th>
              <th className="py-1 pr-3">Zweck</th>
              <th className="py-1">Daten</th>
            </tr>
          </thead>
          <tbody>
            {SERVICES.map(([a, b, c]) => (
              <tr key={a} className="border-b border-black/5 align-top">
                <td className="py-1 pr-3">{a}</td>
                <td className="py-1 pr-3">{b}</td>
                <td className="py-1">{c}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <h2 className="pt-2 text-lg font-bold">Ihre Rechte</h2>
      <p>
        Sie haben das Recht auf Auskunft, Berichtigung, Löschung, Einschränkung, Datenübertragbarkeit und Widerspruch sowie auf Widerruf einer Einwilligung. Beschwerden können Sie an die österreichische
        Datenschutzbehörde richten.
      </p>
    </main>
  );
}
