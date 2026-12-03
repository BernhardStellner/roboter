"use client";
import { useState } from "react";
import BrandLogo from "@/components/BrandLogo";
import { adminCall } from "@/lib/admin/client";

/** Anmeldung bzw. Ersteinrichtung des Passworts (nur möglich, wenn per FTP /daten/EINRICHTEN angelegt wurde) */
export default function LoginForm({ configured, setupAllowed, onLoggedIn }: { configured: boolean; setupAllowed: boolean; onLoggedIn: () => void }) {
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const setup = !configured && setupAllowed;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    if (setup && pw !== pw2) return setErr("Die Passwörter stimmen nicht überein.");
    setBusy(true);
    try {
      await adminCall(setup ? "setup" : "login", { password: pw });
      onLoggedIn();
    } catch (ex) {
      setErr((ex as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="grid min-h-dvh place-items-center bg-surface px-4">
      <form onSubmit={submit} className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-sm">
        <BrandLogo className="mb-4 h-12 w-auto max-w-[220px] object-contain" />
        <h1 className="text-xl font-bold">{setup ? "Admin-Passwort festlegen" : "Admin-Bereich"}</h1>
        <p className="mt-1 text-sm text-anthracite-light">Produkte, Preise und Logo pflegen.</p>
        {!configured && !setupAllowed && (
          <p className="mt-4 rounded-xl bg-yellow-50 p-3 text-sm">
            Der Zugang ist noch nicht eingerichtet. Per FTP im Ordner <b>daten</b> eine leere Datei namens <b>EINRICHTEN</b> anlegen und diese Seite neu laden.
          </p>
        )}
        <label className="mt-5 block text-sm font-medium" htmlFor="pw">
          {setup ? "Neues Passwort (mind. 10 Zeichen)" : "Passwort"}
        </label>
        <input
          id="pw"
          type="password"
          autoComplete={setup ? "new-password" : "current-password"}
          value={pw}
          onChange={(e) => setPw(e.target.value)}
          className="mt-1 w-full rounded-xl border border-black/15 px-3 py-2.5"
          minLength={setup ? 10 : undefined}
          required
        />
        {setup && (
          <>
            <label className="mt-3 block text-sm font-medium" htmlFor="pw2">
              Passwort wiederholen
            </label>
            <input id="pw2" type="password" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} className="mt-1 w-full rounded-xl border border-black/15 px-3 py-2.5" required />
          </>
        )}
        {err && <p className="mt-2 text-sm text-red-700">{err}</p>}
        <button disabled={busy || (!configured && !setupAllowed)} className="mt-5 w-full rounded-xl bg-brand py-3 font-bold text-white disabled:opacity-50">
          {busy ? "Bitte warten …" : setup ? "Passwort speichern" : "Anmelden"}
        </button>
      </form>
    </main>
  );
}
