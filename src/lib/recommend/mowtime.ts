/**
 * Theoretische Mähzeit: eingezeichnete Fläche ÷ Flächenleistung (m²/h inkl. Ladepausen).
 * Rein rechnerisch; Form, Hindernisse, Steigung und Wetter verlängern die tatsächliche Zeit.
 */
export function mowHours(areaM2: number, areaPerHourM2: number | null | undefined): number | null {
  if (!areaPerHourM2 || areaPerHourM2 <= 0 || !(areaM2 > 0)) return null;
  return areaM2 / areaPerHourM2;
}

/** „ca. 3,5 Std.“ bzw. „ca. 45 Min.“ */
export function formatMowTime(h: number): string {
  if (h < 1) return `ca. ${Math.max(5, Math.round((h * 60) / 5) * 5)} Min.`;
  const r = h < 10 ? Math.round(h * 2) / 2 : Math.round(h);
  return `ca. ${r.toLocaleString("de-AT")} Std.`;
}
