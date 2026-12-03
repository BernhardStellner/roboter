import { ProviderUnavailableError } from "@/lib/providers/types";

export const NO_STORE = { "Cache-Control": "no-store" };

/** Einheitliche Fehlerantwort: Ausfall eines Dienstes ist kein stiller Fehler, sondern ein klarer Status. */
export function providerError(e: unknown): Response {
  if (e instanceof ProviderUnavailableError) {
    return Response.json({ error: "unavailable", provider: e.providerId, message: e.message }, { status: 503 });
  }
  console.error(e);
  return Response.json({ error: "internal", message: "Interner Fehler" }, { status: 500 });
}
