import "server-only";
import { createHmac, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";

/**
 * Anmeldung für den Admin-Bereich: ein Passwort für ROTH, kein Benutzerkonto, keine Datenbank.
 *  - ADMIN_PASSWORD_HASH: "scrypt:<salt hex>:<hash hex>" (Doppelpunkte, damit Shell und docker compose nichts ersetzen) (erzeugen mit `node scripts/hash-password.mjs`)
 *  - ADMIN_SECRET: zufälliger Schlüssel zum Signieren des Sitzungs-Cookies (mind. 32 Zeichen)
 * Ohne diese Variablen ist der Admin-Bereich gesperrt.
 */
export const COOKIE = "roth_admin";
const MAX_AGE_S = 8 * 60 * 60;

export function adminConfigured(): boolean {
  return !!process.env.ADMIN_PASSWORD_HASH && (process.env.ADMIN_SECRET?.length ?? 0) >= 32;
}

export function hashPassword(pw: string, salt = randomBytes(16).toString("hex")): string {
  return `scrypt:${salt}:${scryptSync(pw, salt, 64).toString("hex")}`;
}

export function verifyPassword(pw: string, stored = process.env.ADMIN_PASSWORD_HASH ?? ""): boolean {
  const [alg, salt, hash] = stored.split(":");
  if (alg !== "scrypt" || !salt || !hash) return false;
  const a = Buffer.from(hash, "hex");
  const b = scryptSync(pw, salt, a.length);
  return a.length === b.length && timingSafeEqual(a, b);
}

const sign = (payload: string) => createHmac("sha256", process.env.ADMIN_SECRET ?? "").update(payload).digest("base64url");

export function createSessionValue(now = Date.now()): string {
  const payload = String(now + MAX_AGE_S * 1000);
  return `${payload}.${sign(payload)}`;
}

export function validSessionValue(v: string | undefined, now = Date.now()): boolean {
  if (!v || !adminConfigured()) return false;
  const [payload, sig] = v.split(".");
  if (!payload || !sig) return false;
  const expected = Buffer.from(sign(payload));
  const given = Buffer.from(sig);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return false;
  return Number(payload) > now;
}

export async function isAdmin(): Promise<boolean> {
  return validSessionValue((await cookies()).get(COOKIE)?.value);
}

/** für API-Routen: null = angemeldet, sonst Fehlerantwort */
export async function requireAdmin(req?: Request): Promise<NextResponse | null> {
  // gegen CSRF: schreibende Anfragen nur von der eigenen Seite
  if (req && req.method !== "GET") {
    const origin = req.headers.get("origin");
    const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
    if (origin && host && new URL(origin).host !== host) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }
  return (await isAdmin()) ? null : NextResponse.json({ error: "unauthorized" }, { status: 401 });
}

export const sessionCookie = (value: string) => ({
  name: COOKIE,
  value,
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "strict" as const,
  path: "/",
  maxAge: MAX_AGE_S,
});
