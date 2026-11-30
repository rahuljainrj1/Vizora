import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  ...(process.env.VIZORA_STUDIO_TEST === "1" ? { distDir: ".next/studio-test" } : {}),
  experimental: { proxyClientMaxBodySize: "21mb" },
};

export default nextConfig;
