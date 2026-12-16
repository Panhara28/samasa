import type { NextConfig } from "next";

// All data is client-side mock data in Phase 0, so server caching features
// (cacheComponents / partialPrefetching) are intentionally left off.
const nextConfig: NextConfig = {
  turbopack: {
    root: __dirname,
    rules: {
      "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" },
    },
  },
};

export default nextConfig;
