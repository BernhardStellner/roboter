import Link from "next/link";
import { COMPANY } from "@/lib/config/company";
import { DATA_SOURCES } from "@/lib/config/legal";

/** Footer für alle Inhaltsseiten: Anbieter, Rechtliches, Datenquellen mit Lizenz */
export default function SiteFooter() {
  return (
    <footer className="bg-anthracite text-white/80">
      <div className="mx-auto grid max-w-6xl gap-6 px-4 py-10 text-sm md:grid-cols-3">
        <div>
          <p className="font-semibold text-white">{COMPANY.legalName}</p>
          <p>{COMPANY.street}</p>
          <p>
            {COMPANY.postcode} {COMPANY.city}
          </p>
          <p>
            <a className="underline" href={`mailto:${COMPANY.email}`}>
              {COMPANY.email}
            </a>
          </p>
        </div>
        <div>
          <p className="font-semibold text-white">Rechtliches</p>
          <p>
            <Link className="underline" href="/impressum">
              Impressum
            </Link>
          </p>
          <p>
            <Link className="underline" href="/datenschutz">
              Datenschutzerklärung
            </Link>
          </p>
          <p>
            <Link className="underline" href="/impressum#quellen">
              Datenquellen und Lizenzen
            </Link>
          </p>
        </div>
        <div>
          <p className="font-semibold text-white">Karten- und Geodaten</p>
          <ul className="space-y-0.5">
            {DATA_SOURCES.map((s) => (
              <li key={s.use}>
                <a className="underline" href={s.url} target="_blank" rel="noopener noreferrer">
                  {s.credit}
                </a>{" "}
                ({s.license})
              </li>
            ))}
          </ul>
        </div>
      </div>
    </footer>
  );
}

/** Kompakte Links für den Planer und den Admin */
export function LegalLinks({ className = "" }: { className?: string }) {
  return (
    <p className={`flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-anthracite-light ${className}`}>
      <Link href="/impressum" target="_blank" className="underline">
        Impressum
      </Link>
      <Link href="/datenschutz" target="_blank" className="underline">
        Datenschutz
      </Link>
      <Link href="/impressum#quellen" target="_blank" className="underline">
        Quellen: basemap.at, BEV (CC BY 4.0), © OpenStreetMap (ODbL)
      </Link>
    </p>
  );
}
