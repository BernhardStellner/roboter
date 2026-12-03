/**
 * Installationspauschale, wenn beim Produkt kein eigener Betrag hinterlegt ist.
 * Vorgabe ROTH (02.12.2026): 150 Minuten à 1,50 € inkl. USt = 225 €. Im Admin-Bereich änderbar.
 */
export interface InstallationConfig {
  minutes: number;
  /** Minutenpreis brutto in Cent */
  centsPerMinute: number;
}

export const DEFAULT_INSTALLATION: InstallationConfig = { minutes: 150, centsPerMinute: 150 };

/** aktuelle Werte im Browser; werden mit den Produktdaten von /api/products geladen */
let current: InstallationConfig = DEFAULT_INSTALLATION;
export function setInstallationConfig(cfg: InstallationConfig | undefined | null) {
  if (cfg && cfg.minutes > 0 && cfg.centsPerMinute >= 0) current = cfg;
}

export function installationCents(productCents: number | null, cfg: InstallationConfig = current): number {
  return productCents ?? Math.round(cfg.minutes * cfg.centsPerMinute);
}

export function installationNote(productCents: number | null, cfg: InstallationConfig = current): string | undefined {
  if (productCents != null) return undefined;
  return `${cfg.minutes} Minuten à ${(cfg.centsPerMinute / 100).toLocaleString("de-AT", { minimumFractionDigits: 2 })} €`;
}
