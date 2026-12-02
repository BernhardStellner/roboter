import { NextResponse } from "next/server";
import { sessionCookie } from "@/lib/admin/auth";

export const runtime = "nodejs";

export async function POST() {
  const res = NextResponse.json({ ok: true });
  res.cookies.set({ ...sessionCookie(""), maxAge: 0 });
  return res;
}
