import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // eigenständiger Server für das Docker-Image (World4you)
  output: "standalone",
};

export default nextConfig;
