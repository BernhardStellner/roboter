"use client";
import { useState } from "react";

export default function LoginForm({ configured }: { configured: boolean }) {
  const [pw, setPw] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    const r = await fetch("/api/admin/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ password: pw }) });
    setBusy(false);
    if (r.ok) location.reload();
    else setErr((await r.json().catch(() => ({}))).error ?? "Anmeldung fehlgeschlagen.");
  }

  return (
    <main className="grid min-h-dvh place-items-center bg-surface px-4">
      <form onSubmit={submit} className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-sm">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/logo" alt="ROTH powered by LET'S DOIT" className="mb-4 h-12 w-auto" />
        <h1 className="text-xl font-bold">Admin-Bereich</h1>
        <p className="mt-1 text-sm text-anthracite-light">Produkte, Preise und Logo pflegen.</p>
        {!configured && (
          <p className="mt-4 rounded-xl bg-yellow-50 p-3 text-sm">
            Der Zugang ist noch nicht eingerichtet. Auf dem Server ADMIN_PASSWORD_HASH und ADMIN_SECRET setzen (siehe README, Abschnitt Admin).
          </p>
        )}
        <label className="mt-5 block text-sm font-medium" htmlFor="pw">
          Passwort
        </label>
        <input
          id="pw"
          type="password"
          autoComplete="current-password"
          value={pw}
          onChange={(e) => setPw(e.target.value)}
          className="mt-1 w-full rounded-xl border border-black/15 px-3 py-2.5"
          required
        />
        {err && <p className="mt-2 text-sm text-red-700">{err}</p>}
        <button disabled={busy || !configured} className="mt-5 w-full rounded-xl bg-brand py-3 font-bold text-white disabled:opacity-50">
          {busy ? "Anmelden …" : "Anmelden"}
        </button>
      </form>
    </main>
  );
}
