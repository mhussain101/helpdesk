import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@": path.resolve(import.meta.dirname, "src") } },
  test: {
    include: ["src/**/*.test.ts", "scripts/**/*.test.mts"],
    environment: "node",
    // In this order: the snapshots go in the run's own temporary folder.
    globalSetup: ["src/test/temp-folder.ts", "src/test/database-snapshots.ts"],
    setupFiles: ["src/test/close-databases.ts"],
    // The slowest take 11 seconds on CI's usual machine and over 20 on its slow ones, about half as fast.
    testTimeout: 40_000,
    // Set-up makes several databases, which takes a busy CI machine longer than the usual 10 seconds.
    hookTimeout: 40_000,
    // One worker for each core, less one, is Vitest's own choice. Nine took about 11 GB, and the owner's Mac has 16 for everything.
    maxWorkers: process.platform === "darwin" ? 2 : undefined,
  },
});
