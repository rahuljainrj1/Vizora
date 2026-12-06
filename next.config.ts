import type { NextConfig } from "next";
import { lanDevOrigin } from "./lib/dev-origin";

const nextConfig: NextConfig = {
  allowedDevOrigins: [new URL(lanDevOrigin).hostname],
  ...(process.env.VIZORA_STUDIO_TEST === "1" ? { distDir: ".next/studio-test" } : {}),
  ...(process.env.VIZORA_ESTIMATES_TEST === "1" ? { distDir: ".next/estimates-test" } : {}),
  experimental: { proxyClientMaxBodySize: "21mb", staleTimes: { dynamic: 60 } },
};

export default nextConfig;
