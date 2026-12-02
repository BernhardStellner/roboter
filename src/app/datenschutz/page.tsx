import type { Metadata } from "next";

export const metadata: Metadata = { title: "Datenschutzerklärung (Entwurf)", robots: { index: false } };

export default function Page() {
  return (
    <main className="mx-auto max-w-3xl px-4 py-12">
      <p className="mb-4 rounded-lg bg-yellow-100 p-3 text-sm">
        ENTWURF – dieser Text ist noch nicht juristisch geprüft und wird vor Livegang durch die Rechtsberatung von LET&apos;S DOIT ROTH ersetzt.
      </p>
      <h1 className="text-3xl font-bold">Datenschutzerklärung</h1>
      <p className="mt-4 text-anthracite-light">Inhalt folgt.</p>
    </main>
  );
}
