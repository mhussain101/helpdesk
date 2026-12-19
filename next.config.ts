import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Database drivers run as normal Node packages instead of being bundled (PGlite ships a WebAssembly file).
  serverExternalPackages: ["@electric-sql/pglite", "pg"],
  cacheComponents: true,
  partialPrefetching: true,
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
