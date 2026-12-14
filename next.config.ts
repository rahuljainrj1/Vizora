import type { NextConfig } from "next";
import { lanDevOrigin } from "./lib/dev-origin";

const nextConfig: NextConfig = {
  async headers() {
    return [{
      source: "/session/:path*",
      headers: [
        { key: "Cache-Control", value: "private, no-store" },
        { key: "Referrer-Policy", value: "no-referrer" },
        { key: "X-Frame-Options", value: "DENY" },
        { key: "X-Content-Type-Options", value: "nosniff" },
      ],
    }, {
      source: "/api/session/:path*",
      headers: [
        { key: "Cache-Control", value: "private, no-store" },
        { key: "Referrer-Policy", value: "no-referrer" },
        { key: "X-Frame-Options", value: "DENY" },
        { key: "X-Content-Type-Options", value: "nosniff" },
      ],
    }];
  },
  allowedDevOrigins: [new URL(lanDevOrigin).hostname],
  ...(process.env.VIZORA_STUDIO_TEST === "1" ? { distDir: ".next/studio-test" } : {}),
  ...(process.env.VIZORA_CATALOGUE_TEST === "1" ? { distDir: ".next/catalogue-test" } : {}),
  ...(process.env.VIZORA_ESTIMATES_TEST === "1" ? { distDir: ".next/estimates-test" } : {}),
  ...(process.env.VIZORA_COMPONENT_TEST === "1" ? { distDir: ".next/component-test" } : {}),
  experimental: { proxyClientMaxBodySize: "21mb", staleTimes: { dynamic: 60 } },
};

export default nextConfig;
