import type { NextConfig } from "next";

// Extra image hosts, e.g. the r2.dev URL of a development bucket (MEDIA_BASE_URL of the API).
const extraMediaHosts = (process.env.MEDIA_EXTRA_HOSTS ?? "")
  .split(",")
  .map((host) => host.trim())
  .filter(Boolean)
  .map((hostname) => ({ protocol: "https" as const, hostname }));

// Hosts other than localhost that may open the dev server, e.g. a Tailscale IP or "**.ts.net"
// to test from a phone. Development only: `next build` ignores it.
const devOrigins = (process.env.DEV_ALLOWED_ORIGINS ?? "")
  .split(",")
  .map((host) => host.trim())
  .filter(Boolean);

const nextConfig: NextConfig = {
  allowedDevOrigins: devOrigins,
  // Self-contained server bundle for the Docker image on VPS-APP (docs/architecture.md).
  output: "standalone",
  cacheComponents: true,
  partialPrefetching: true,
  images: {
    // Media on Cloudflare R2 behind the CDN (MEDIA_BASE_URL / LEGACY_MEDIA_BASE_URL of the API)
    remotePatterns: [{ protocol: "https", hostname: "images.nhadepqua.com.vn" }, ...extraMediaHosts],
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
