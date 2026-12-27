import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@": path.resolve(import.meta.dirname, "src") } },
  test: {
    include: ["src/**/*.test.ts", "scripts/**/*.test.mts"],
    environment: "node",
    setupFiles: ["src/test/close-databases.ts"],
    testTimeout: 20_000,
    // Set-up makes several databases, which takes a busy CI machine longer than the usual 10 seconds.
    hookTimeout: 30_000,
  },
});
