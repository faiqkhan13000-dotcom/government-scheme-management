import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  env: {
    NEXT_PUBLIC_PDF_LIMIT_MIB: process.env.VERCEL ? "4" : "20",
  },
};

export default nextConfig;
