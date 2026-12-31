import { defineConfig, devices } from "@playwright/test";

// Builds and starts the real app on throwaway in-process databases (in .data).
// Browsers pose as a fresh client IP address each run (the app reads it from x-forwarded-for locally, in the
// 198.18.0.0/15 benchmarking range): the per-IP limits (#12, #45) are kept in a database that outlives a run.
const runIp = `198.18.${Math.floor(Math.random() * 256)}.${1 + Math.floor(Math.random() * 254)}`;

export default defineConfig({
  testDir: "e2e",
  // CI splits the suite by test, not by file, over several machines (scripts/browser-tests), so no file is too big for one.
  // Each machine runs one test at a time: they share one app, and some count every workspace database it has.
  fullyParallel: true,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["list"]] : "list",
  // A fixed place timezone: CI machines say UTC, which sign-up never pre-selects (#8). And a country, as Vercel sends
  // it: without one sign-up has no data region selected (#213). A test that sets its own headers replaces both of these.
  // actionTimeout: a click or fill on something that never comes fails in 15 seconds and says what it waited for, rather than
  // using up the whole test's time.
  use: { baseURL: "http://localhost:3000", trace: "retain-on-failure", actionTimeout: 15_000, timezoneId: "Europe/London", extraHTTPHeaders: { "x-forwarded-for": runIp, "x-vercel-ip-country": "GB" } },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: "npm run build && npm run start",
    url: "http://localhost:3000",
    reuseExistingServer: !process.env.CI,
    timeout: 240_000,
  },
});
