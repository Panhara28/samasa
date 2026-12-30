import type { NextConfig } from "next";

/**
 * Sent with every response. The app is never shown inside another site's frame (so no one can trick
 * a user into clicking through it there), the browser doesn't guess file types, links don't leak
 * the full address, and the page gets no camera, microphone or location. The policy leaves scripts
 * alone: Next's inline scripts would need a per-request nonce for that.
 */
export const SECURITY_HEADERS = [
  {
    key: "Content-Security-Policy",
    value: "frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'",
  },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

// All data is client-side mock data in Phase 0, so server caching features
// (cacheComponents / partialPrefetching) are intentionally left off.
const nextConfig: NextConfig = {
  turbopack: {
    root: __dirname,
    rules: {
      "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" },
    },
  },
  headers: async () => [{ source: "/:path*", headers: SECURITY_HEADERS }],
};

export default nextConfig;
