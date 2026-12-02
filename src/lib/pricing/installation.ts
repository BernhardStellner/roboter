/**
 * Installation: Standardzeit × Minutensatz (brutto inkl. USt), Vorgabe ROTH 02.12.2026.
 * Ein im Admin je Produkt gepflegter Installationspreis hat Vorrang.
 */
export const DEFAULT_INSTALLATION = {
  minutes: 150,
  centsPerMinute: 150,
};

export function installationCents(productCents: number | null | undefined, cfg = DEFAULT_INSTALLATION): number {
  return productCents ?? Math.round(cfg.minutes * cfg.centsPerMinute);
}

export function installationNote(productCents: number | null | undefined, cfg = DEFAULT_INSTALLATION): string | undefined {
  if (productCents != null) return undefined;
  return `${cfg.minutes} Minuten à ${(cfg.centsPerMinute / 100).toLocaleString("de-AT", { minimumFractionDigits: 2 })} €`;
}
