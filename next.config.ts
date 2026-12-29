import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Database drivers run as normal Node packages instead of being bundled (PGlite ships a WebAssembly file).
  serverExternalPackages: ["@electric-sql/pglite", "pg"],
  // Workspace databases are made and migrated while the app runs (#75), so every route ships their migrations.
  // HEIC pictures are read in a thread of its own (src/lib/heic.ts), whose files the build can't find by itself.
  outputFileTracingIncludes: {
    "/**": ["./drizzle-workspace/**/*", "./src/lib/heic-worker.mjs", "./node_modules/libheif-js/{package.json,wasm-bundle.js}", "./node_modules/libheif-js/libheif-wasm/libheif-bundle.js"],
  },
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
