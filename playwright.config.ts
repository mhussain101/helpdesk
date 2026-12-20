import { defineConfig, devices } from "@playwright/test";

// Builds and starts the real app on a throwaway in-process database (.data/pglite).
export default defineConfig({
  testDir: "e2e",
  fullyParallel: false,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? "github" : "list",
  // A fixed place timezone: CI machines say UTC, which sign-up never pre-selects (#8).
  use: { baseURL: "http://localhost:3000", trace: "retain-on-failure", timezoneId: "Europe/London" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: "npm run build && npm run start",
    url: "http://localhost:3000",
    reuseExistingServer: !process.env.CI,
    timeout: 240_000,
  },
});
