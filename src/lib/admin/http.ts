import "server-only";
import { NextResponse } from "next/server";

export function writeError(e: unknown) {
  console.error(e);
  return NextResponse.json(
    { error: "Speichern nicht möglich: Das Datenverzeichnis ist nicht beschreibbar (auf Vercel-Vorschauen normal, auf dem Server DATA_DIR prüfen)." },
    { status: 500 },
  );
}
