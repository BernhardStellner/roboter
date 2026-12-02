import { NextResponse } from "next/server";
import { adminConfigured, createSessionValue, sessionCookie, verifyPassword } from "@/lib/admin/auth";
import { limited, NO_STORE } from "@/lib/server/api";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const lim = limited(req, "admin-login", 5, 5 * 60_000);
  if (lim) return lim;
  if (!adminConfigured()) return NextResponse.json({ error: "Der Admin-Zugang ist noch nicht eingerichtet (ADMIN_PASSWORD_HASH, ADMIN_SECRET)." }, { status: 503 });
  const { password } = (await req.json().catch(() => ({}))) as { password?: string };
  if (typeof password !== "string" || !verifyPassword(password)) {
    return NextResponse.json({ error: "Passwort falsch." }, { status: 401, headers: NO_STORE });
  }
  const res = NextResponse.json({ ok: true }, { headers: NO_STORE });
  res.cookies.set(sessionCookie(createSessionValue()));
  return res;
}
