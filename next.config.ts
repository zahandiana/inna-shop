import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // URL-urile din WordPress se termină cu „/” — le păstrăm identice pentru SEO.
  trailingSlash: true,
  // Drizzle + pg rulează doar pe server.
  serverExternalPackages: ["pg"],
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
