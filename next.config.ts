import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Database drivers run as normal Node packages instead of being bundled (PGlite ships a WebAssembly file).
  serverExternalPackages: ["@electric-sql/pglite", "pg"],
  // Workspace databases are made and migrated while the app runs (#75), so every route ships their migrations.
  outputFileTracingIncludes: { "/**": ["./drizzle-workspace/**/*"] },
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
