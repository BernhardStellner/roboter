import "server-only";
import { NextResponse } from "next/server";
import { ProviderUnavailableError } from "@/lib/providers/types";
import { clientKey, rateLimit } from "./rate-limit";

export function limited(req: Request, name: string, limit: number, windowMs = 60_000): NextResponse | null {
  const r = rateLimit(`${name}:${clientKey(req)}`, limit, windowMs);
  if (r.ok) return null;
  return NextResponse.json({ error: "Zu viele Anfragen. Bitte kurz warten." }, { status: 429, headers: { "Retry-After": String(r.retryAfterS) } });
}

/** Einheitliche Fehlerantwort: Ausfall eines Dienstes ist kein stiller Fehler, sondern ein klarer Status. */
export function providerError(e: unknown): NextResponse {
  if (e instanceof ProviderUnavailableError) {
    return NextResponse.json({ error: "unavailable", provider: e.providerId, message: e.message }, { status: 503 });
  }
  console.error(e);
  return NextResponse.json({ error: "internal", message: "Interner Fehler" }, { status: 500 });
}

export const NO_STORE = { "Cache-Control": "no-store" };
