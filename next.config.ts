import type { NextConfig } from "next";

// Keep Turbopack, Playwright and production from overwriting each other's chunks.
const nextConfig: NextConfig = {
  distDir: process.env.NODE_ENV === "development"
    ? (process.env.PORTAL_E2E === "1" ? ".next-e2e" : ".next-dev")
    : ".next",
};

export default nextConfig;
