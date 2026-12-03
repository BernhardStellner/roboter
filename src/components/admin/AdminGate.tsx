"use client";
import { useCallback, useEffect, useState } from "react";
import { adminCall } from "@/lib/admin/client";
import AdminApp from "./AdminApp";
import LoginForm from "./LoginForm";

type Session = { loggedIn: boolean; configured: boolean; setupAllowed: boolean };

/** Prüft die Anmeldung bei der PHP-Schnittstelle und zeigt Login oder Admin */
export default function AdminGate() {
  const [s, setS] = useState<Session | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const check = useCallback(() => {
    adminCall<Session>("session")
      .then(setS)
      .catch(() => setErr("Die Admin-Schnittstelle ist nicht erreichbar. Läuft die Seite auf dem World4you-Webspace mit PHP?"));
  }, []);
  useEffect(check, [check]);

  if (err) return <p className="m-6 rounded-xl bg-yellow-50 p-4 text-sm">{err}</p>;
  if (!s) return <p className="m-6 text-sm">Lade …</p>;
  if (!s.loggedIn) return <LoginForm configured={s.configured} setupAllowed={s.setupAllowed} onLoggedIn={check} />;
  return <AdminApp />;
}
