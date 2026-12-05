import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Self-contained server bundle for the Docker image on VPS-APP (docs/architecture.md).
  output: "standalone",
  cacheComponents: true,
  partialPrefetching: true,
  images: {
    // Media on Cloudflare R2 behind the CDN (MEDIA_BASE_URL / LEGACY_MEDIA_BASE_URL of the API)
    remotePatterns: [{ protocol: "https", hostname: "images.nhadepqua.com.vn" }],
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
