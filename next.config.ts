import type { NextConfig } from "next";

/**
 * Statischer Export: die Seite läuft ohne eigenen Server auf dem World4you-Webspace (Upload per FTP).
 * `npm run build` erzeugt den Ordner out/ – dessen Inhalt kommt nach roboter.roth-wt.com.
 */
const nextConfig: NextConfig = {
  output: "export",
  trailingSlash: true,
  images: { unoptimized: true },
};

export default nextConfig;
