import Link from "next/link";
import { COMPANY } from "@/lib/config/company";

const STEPS = [
  { n: "1", title: "Adresse eingeben", text: "Wir zeigen Ihr Grundstück auf dem aktuellen Luftbild." },
  { n: "2", title: "Rasen einzeichnen", text: "Mähflächen und Hindernisse mit wenigen Fingertipps markieren." },
  { n: "3", title: "Passende Geräte sehen", text: "Wir prüfen Fläche, Steigung und Engstellen und empfehlen geeignete Modelle." },
  { n: "4", title: "Kosten & Wunschtermin", text: "Gesamtkosten inklusive Installation und Anfahrt – unverbindlich anfragen." },
];

const BENEFITS = [
  { title: "Herstellerübergreifend", text: "Husqvarna, Segway Navimow, Kress und Gardena im direkten Vergleich – ausgewählt nach Ihrem Garten, nicht nach Werbebudget." },
  { title: "Installation vom Fachhändler", text: "Wir stellen auf, richten Ladestation und App ein, legen die Mähzonen an und zeigen Ihnen alles." },
  { title: "Transparente Kosten", text: "Gerät, Installation und Anfahrt nach tatsächlichen Straßenkilometern – vorab sichtbar." },
  { title: "Aus dem Waldviertel", text: "Persönliche Betreuung aus Waidhofen an der Thaya, für Gärten in Gmünd, Zwettl, Horn und der ganzen Region." },
];

const FAQ = [
  {
    q: "Muss ich mich registrieren?",
    a: "Nein. Sie planen ohne Konto. Ihre Planung wird nur in Ihrem Browser zwischengespeichert, bis Sie selbst eine Anfrage senden oder das PDF herunterladen.",
  },
  {
    q: "Wie genau sind Luftbild und Grundstücksgrenzen?",
    a: "Wir nutzen amtliche Luftbilder und die digitale Katastralmappe. Beides kann vom aktuellen Zustand abweichen. Sie prüfen und korrigieren die Flächen deshalb selbst, und wir bestätigen die technische Machbarkeit vor der Installation.",
  },
  {
    q: "Ist der angezeigte Preis verbindlich?",
    a: "Nein, es handelt sich um eine unverbindliche Kostenschätzung. Das endgültige Angebot erhalten Sie von uns nach Prüfung Ihrer Planung.",
  },
  {
    q: "Was passiert mit meinen Daten?",
    a: "Kontaktdaten erheben wir erst, wenn Sie eine Anfrage senden – ausschließlich zur Bearbeitung dieser Anfrage. Eigentümerdaten zu Grundstücken werden nicht abgefragt.",
  },
  {
    q: "Mein Garten ist steil oder verwinkelt – geht das trotzdem?",
    a: "Die Planung zeigt, welche Bereiche kritisch sein könnten. Bei schwierigen Gärten melden wir uns für eine kurze Abklärung oder vereinbaren einen Besichtigungstermin.",
  },
];

const MANUFACTURERS = ["Husqvarna", "Segway Navimow", "Kress", "Gardena"];

export default function Home() {
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "HardwareStore",
    name: `${COMPANY.brand} – ${COMPANY.legalName}`,
    email: COMPANY.email,
    url: COMPANY.website,
    address: { "@type": "PostalAddress", streetAddress: COMPANY.street, postalCode: COMPANY.postcode, addressLocality: COMPANY.city, addressCountry: "AT" },
    areaServed: ["Waldviertel", "Waidhofen an der Thaya", "Gmünd", "Zwettl", "Horn"],
  };
  return (
    <main>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <header className="border-b border-black/5">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
          {/* Logo: vom Kunden bereitgestellt; austauschbar über den Admin-Bereich (Route /brand/logo) */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/logo" alt="ROTH powered by LET'S DOIT" width={160} height={100} className="h-14 w-auto md:h-16" />
          <a href={COMPANY.website} className="text-sm underline-offset-4 hover:underline">
            Zur ROTH-Website
          </a>
        </div>
      </header>

      <section className="bg-gradient-to-b from-lawn-light to-white">
        <div className="mx-auto max-w-6xl px-4 py-16 md:py-24">
          <p className="mb-3 text-sm font-semibold uppercase tracking-wider text-lawn">Mähroboter-Gartenplaner für das Waldviertel</p>
          <h1 className="max-w-3xl text-4xl font-extrabold leading-tight md:text-5xl">Welcher Mähroboter passt zu Ihrem Garten?</h1>
          <p className="mt-5 max-w-2xl text-lg text-anthracite-light">
            Planen Sie Ihren Garten online, vergleichen Sie die besten Mähroboter und erfahren Sie sofort, was Ihr neuer Gartenhelfer inklusive Installation kostet.
          </p>
          <Link
            href="/planer"
            className="mt-8 inline-block rounded-xl bg-brand px-7 py-4 text-lg font-bold text-white shadow-lg shadow-brand/20 transition hover:bg-brand-dark focus:outline-none focus-visible:ring-4 focus-visible:ring-brand/30"
          >
            Jetzt Garten kostenlos planen
          </Link>
          <p className="mt-3 text-sm text-anthracite-light">Ohne Registrierung · in etwa 5–8 Minuten</p>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-14">
        <h2 className="text-2xl font-bold">So funktioniert&apos;s</h2>
        <ol className="mt-6 grid gap-4 md:grid-cols-4">
          {STEPS.map((s) => (
            <li key={s.n} className="rounded-2xl border border-black/5 bg-surface p-5">
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-anthracite font-bold text-white">{s.n}</span>
              <h3 className="mt-3 font-semibold">{s.title}</h3>
              <p className="mt-1 text-sm text-anthracite-light">{s.text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="bg-surface">
        <div className="mx-auto max-w-6xl px-4 py-14">
          <h2 className="text-2xl font-bold">Ihre Vorteile mit ROTH</h2>
          <div className="mt-6 grid gap-4 md:grid-cols-2">
            {BENEFITS.map((b) => (
              <div key={b.title} className="rounded-2xl bg-white p-6 shadow-sm">
                <h3 className="font-semibold">{b.title}</h3>
                <p className="mt-1 text-anthracite-light">{b.text}</p>
              </div>
            ))}
          </div>
          {/* Herstellernamen als Text; Logos erst nach schriftlicher Freigabe durch die Hersteller (Markenrecht). */}
          <p className="mt-8 text-sm text-anthracite-light">
            Marken im Vergleich: {MANUFACTURERS.join(" · ")}. Alle Marken sind Eigentum der jeweiligen Inhaber.
          </p>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-14">
        <h2 className="text-2xl font-bold">Mähroboter mit Installation im Waldviertel</h2>
        <p className="mt-3 max-w-3xl text-anthracite-light">
          Wir installieren Mähroboter in Waidhofen an der Thaya, Gmünd, Zwettl, Horn und den umliegenden Gemeinden. Die Anfahrt berechnen wir nach
          tatsächlichen Straßenkilometern ab unserem Standort in Waidhofen an der Thaya.
        </p>
      </section>

      <section className="bg-surface">
        <div className="mx-auto max-w-3xl px-4 py-14">
          <h2 className="text-2xl font-bold">Häufige Fragen</h2>
          <div className="mt-6 divide-y divide-black/10 rounded-2xl bg-white">
            {FAQ.map((f) => (
              <details key={f.q} className="group p-5">
                <summary className="cursor-pointer list-none font-semibold marker:hidden">
                  {f.q}
                  <span className="float-right text-brand transition group-open:rotate-45">+</span>
                </summary>
                <p className="mt-2 text-anthracite-light">{f.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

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
            {/* Entwürfe – juristische Prüfung ausstehend */}
            <p>
              <Link className="underline" href="/datenschutz">Datenschutz (Entwurf)</Link>
            </p>
            <p>
              <Link className="underline" href="/impressum">Impressum (Entwurf)</Link>
            </p>
          </div>
          <div>
            <p className="font-semibold text-white">Kartendaten</p>
            <p>
              Datenquelle: <a className="underline" href="https://basemap.at">basemap.at</a> (CC BY 4.0) · Kataster und Höhendaten: BEV (CC BY 4.0) · ©
              OpenStreetMap-Mitwirkende (ODbL)
            </p>
          </div>
        </div>
      </footer>
    </main>
  );
}
