import type { Metadata, Viewport } from "next";
import "./globals.css";

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || "https://roboter.roth-wt.com";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: "Mähroboter online planen im Waldviertel | LET'S DOIT ROTH", template: "%s | ROTH Mähroboter-Gartenplaner" },
  description:
    "Garten online planen, passende Mähroboter von Husqvarna, Segway Navimow, Kress und Gardena vergleichen und Kosten inklusive Installation im Waldviertel erfahren.",
  alternates: { canonical: "/" },
  openGraph: { locale: "de_AT", type: "website", siteName: "ROTH Mähroboter-Gartenplaner" },
};

export const viewport: Viewport = { themeColor: "#009397", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="de-AT">
      <body className="antialiased font-sans">{children}</body>
    </html>
  );
}
