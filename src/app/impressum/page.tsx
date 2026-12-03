import type { Metadata } from "next";
import Link from "next/link";
import SiteFooter from "@/components/legal/SiteFooter";
import LegalDetails from "@/components/legal/LegalDetails";
import { COMPANY } from "@/lib/config/company";
import { DATA_SOURCES } from "@/lib/config/legal";

export const metadata: Metadata = { title: "Impressum", robots: { index: false } };

export default function Page() {
  return (
    <>
      <main className="mx-auto max-w-3xl space-y-4 px-4 py-12 text-sm leading-relaxed">
        <Link href="/" className="text-brand underline">
          ← Zur Startseite
        </Link>
        <p className="rounded-lg bg-yellow-100 p-3">Hinweis: Dieser Text ist ein Entwurf und muss vor dem Livegang rechtlich geprüft werden.</p>
        <h1 className="text-3xl font-bold">Impressum</h1>
        <p className="text-anthracite-light">Informationen nach § 5 E-Commerce-Gesetz, § 14 Unternehmensgesetzbuch und Offenlegung nach § 25 Mediengesetz</p>
        <div>
          <p className="font-semibold">
            {COMPANY.legalName} ({COMPANY.brand})
          </p>
          <p>{COMPANY.street}</p>
          <p>
            {COMPANY.postcode} {COMPANY.city}, {COMPANY.country}
          </p>
          <p>
            E-Mail:{" "}
            <a className="underline" href={`mailto:${COMPANY.email}`}>
              {COMPANY.email}
            </a>
          </p>
          <p>
            Website:{" "}
            <a className="underline" href={COMPANY.website}>
              {COMPANY.website.replace("https://", "")}
            </a>
          </p>
        </div>
        <LegalDetails />
        <h2 className="pt-2 text-lg font-bold">Grundlegende Richtung (§ 25 MedienG)</h2>
        <p>Information über Mähroboter, unverbindliche Gartenplanung und Anfrage eines individuellen Angebots bei {COMPANY.brand}.</p>
        <h2 className="pt-2 text-lg font-bold">Haftung</h2>
        <p>
          Die Planung ist eine unverbindliche Schätzung. Grundstücksgrenzen, Flächen und Steigungen werden aus amtlichen Geodaten und Luftbildern abgeleitet und können ungenau oder veraltet sein. Preise
          sind unverbindliche Verkaufspreise (UVP) inkl. USt. Für Inhalte verlinkter externer Seiten sind deren Betreiber verantwortlich.
        </p>
        <h2 id="quellen" className="scroll-mt-6 pt-2 text-lg font-bold">
          Datenquellen und Lizenzen
        </h2>
        <ul className="list-disc space-y-1 pl-5">
          {DATA_SOURCES.map((s) => (
            <li key={s.use}>
              <strong>{s.use}:</strong>{" "}
              <a className="underline" href={s.url} target="_blank" rel="noopener noreferrer">
                {s.name}
              </a>
              , Lizenz {s.license}
              {s.license.startsWith("CC") ? (
                <>
                  {" "}
                  (
                  <a className="underline" href="https://creativecommons.org/licenses/by/4.0/deed.de" target="_blank" rel="noopener noreferrer">
                    Lizenztext
                  </a>
                  ){s.changes ? `, verändert: ${s.changes}` : ""}
                </>
              ) : (
                <>
                  {" "}
                  (
                  <a className="underline" href="https://opendatacommons.org/licenses/odbl/" target="_blank" rel="noopener noreferrer">
                    Lizenztext
                  </a>
                  )
                </>
              )}
            </li>
          ))}
          <li>
            <strong>Produktfotos, Produktnamen und Marken:</strong> jeweiliger Hersteller. Die Marken gehören ihren Inhabern.
          </li>
        </ul>
      </main>
      <SiteFooter />
    </>
  );
}
