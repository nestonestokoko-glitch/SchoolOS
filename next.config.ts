import type { NextConfig } from "next";
import path from "node:path";

const nextConfig: NextConfig = {
  distDir: process.env.NEXT_DIST_DIR || ".next",
  ...(process.env.SCHOOLOS_STANDALONE === "true" ? { output: "standalone" as const, outputFileTracingRoot: path.resolve(".") } : {}),
  reactStrictMode: true,
  devIndicators: false,
  images: { unoptimized: true },
  experimental: {
    preloadEntriesOnStart: false,
    appDocumentPreloading: false,
    cpus: 1,
  },
  serverExternalPackages: ["mysql2", "sql.js"],
};

export default nextConfig;
