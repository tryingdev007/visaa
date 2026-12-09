import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // VISA WORLD is a static HTML/CSS/JS site in /public.
  async rewrites() {
    return {
      beforeFiles: [{ source: "/", destination: "/index.html" }],
      afterFiles: [],
      fallback: [],
    };
  },
};

export default nextConfig;
