// Erzeugt ADMIN_PASSWORD_HASH und einen zufälligen ADMIN_SECRET für den Admin-Bereich.
// Aufruf: node scripts/hash-password.mjs "MeinPasswort"
import { randomBytes, scryptSync } from "node:crypto";

const pw = process.argv[2];
if (!pw || pw.length < 10) {
  console.error("Bitte ein Passwort mit mindestens 10 Zeichen angeben.");
  process.exit(1);
}
const salt = randomBytes(16).toString("hex");
console.log(`ADMIN_PASSWORD_HASH=scrypt:${salt}:${scryptSync(pw, salt, 64).toString("hex")}`);
console.log(`ADMIN_SECRET=${randomBytes(32).toString("base64url")}`);
