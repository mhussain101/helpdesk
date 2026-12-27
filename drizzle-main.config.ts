import { defineConfig } from "drizzle-kit";

// `npm run db:generate:main` turns changes in src/db/main-schema.ts into a new SQL file in drizzle-main/, for the main
// database (#218). It is migrated first at each deploy (scripts/migrate.mts), and on your laptop on first use.
export default defineConfig({
  dialect: "postgresql",
  schema: "./src/db/main-schema.ts",
  out: "./drizzle-main",
});
