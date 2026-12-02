/**
 * Produktfotos der Hersteller (Freigabe durch ROTH, 02.12.2026). Quelle je Bild in public/products/SOURCES.md.
 * Im Admin-Bereich durch eigene Bilder ersetzbar.
 */
export const PRODUCT_IMAGES: Record<string, { src: string; credit: string }> = {
  "gardena-sileno-city-600-m": { src: "/products/gardena-sileno-city-600-m.jpg", credit: "Gardena" },
  "gardena-sileno-minimo-250-m": { src: "/products/gardena-sileno-minimo-250-m.jpg", credit: "Gardena" },
  "gardena-sileno-minimo-500-m": { src: "/products/gardena-sileno-minimo-500-m.jpg", credit: "Gardena" },
  "gardena-smart-sileno-free-1200-m": { src: "/products/gardena-smart-sileno-free-1200-m.jpg", credit: "Gardena" },
  "gardena-smart-sileno-free-600-m": { src: "/products/gardena-smart-sileno-free-600-m.jpg", credit: "Gardena" },
  "gardena-smart-sileno-free-700-m": { src: "/products/gardena-smart-sileno-free-700-m.jpg", credit: "Gardena" },
  "gardena-smart-sileno-free-800-m": { src: "/products/gardena-smart-sileno-free-800-m.jpg", credit: "Gardena" },
  "gardena-smart-sileno-max-1000-m": { src: "/products/gardena-smart-sileno-max-1000-m.jpg", credit: "Gardena" },
  "gardena-smart-sileno-max-1200-m": { src: "/products/gardena-smart-sileno-max-1200-m.jpg", credit: "Gardena" },
  "gardena-smart-sileno-max-1500-m": { src: "/products/gardena-smart-sileno-max-1500-m.jpg", credit: "Gardena" },
  "gardena-smart-sileno-max-800-m": { src: "/products/gardena-smart-sileno-max-800-m.jpg", credit: "Gardena" },
  "gardena-smart-sileno-pro-600-m": { src: "/products/gardena-smart-sileno-pro-600-m.jpg", credit: "Gardena" },
  "husqvarna-automower-305": { src: "/products/husqvarna-automower-305.jpg", credit: "Husqvarna" },
  "husqvarna-automower-305e-nera": { src: "/products/husqvarna-automower-305e-nera.jpg", credit: "Husqvarna" },
  "husqvarna-automower-310e-nera": { src: "/products/husqvarna-automower-310e-nera.jpg", credit: "Husqvarna" },
  "husqvarna-automower-312v": { src: "/products/husqvarna-automower-312v.jpg", credit: "Husqvarna" },
  "husqvarna-automower-315-mark-ii": { src: "/products/husqvarna-automower-315-mark-ii.jpg", credit: "Husqvarna" },
  "husqvarna-automower-320-nera": { src: "/products/husqvarna-automower-320-nera.jpg", credit: "Husqvarna" },
  "husqvarna-automower-430v-nera": { src: "/products/husqvarna-automower-430v-nera.jpg", credit: "Husqvarna" },
  "husqvarna-automower-435x-awd-nera-mit-epos": { src: "/products/husqvarna-automower-435x-awd-nera-mit-epos.jpg", credit: "Husqvarna" },
  "husqvarna-automower-450v-nera": { src: "/products/husqvarna-automower-450v-nera.jpg", credit: "Husqvarna" },
  "husqvarna-automower-aspire-r4": { src: "/products/husqvarna-automower-aspire-r4.jpg", credit: "Husqvarna" },
  "husqvarna-automower-aspire-r6v": { src: "/products/husqvarna-automower-aspire-r6v.jpg", credit: "Husqvarna" },
  "kress-rtkn-kr160e": { src: "/products/kress-rtkn-kr160e.jpg", credit: "Kress" },
  "kress-rtkn-kr171e": { src: "/products/kress-rtkn-kr171e.jpg", credit: "Kress" },
  "kress-rtkn-kr172e": { src: "/products/kress-rtkn-kr172e.jpg", credit: "Kress" },
  "kress-rtkn-kr174e": { src: "/products/kress-rtkn-kr174e.jpg", credit: "Kress" },
  "kress-rtkn-kr230e": { src: "/products/kress-rtkn-kr230e.jpg", credit: "Kress" },
  "kress-rtkn-kr233e": { src: "/products/kress-rtkn-kr233e.jpg", credit: "Kress" },
  "kress-rtkn-kr234e": { src: "/products/kress-rtkn-kr234e.jpg", credit: "Kress" },
  "kress-rtkn-kr236e": { src: "/products/kress-rtkn-kr236e.jpg", credit: "Kress" },
  "segway-navimow-h210e": { src: "/products/segway-navimow-h210e.jpg", credit: "Segway" },
  "segway-navimow-h215e": { src: "/products/segway-navimow-h215e.jpg", credit: "Segway" },
  "segway-navimow-i210e-awd": { src: "/products/segway-navimow-i210e-awd.jpg", credit: "Segway" },
  "segway-navimow-x315e": { src: "/products/segway-navimow-x315e.jpg", credit: "Segway" },
  "segway-navimow-x420e-awd": { src: "/products/segway-navimow-x420e-awd.jpg", credit: "Segway" },
};

/** Herstellerlogos (Quelle in public/brands/SOURCES.md) */
export const BRAND_LOGOS: Record<string, string> = {
  Husqvarna: "/brands/husqvarna.svg",
  "Segway Navimow": "/brands/navimow.svg",
  Kress: "/brands/kress.png",
  Gardena: "/brands/gardena.svg",
};
