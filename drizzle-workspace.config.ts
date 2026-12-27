import { defineConfig } from "drizzle-kit";

// `npm run db:generate:workspace` turns changes in src/db/workspace-schema.ts into a new SQL file in
// drizzle-workspace/. They run on every workspace database at deploy (scripts/migrate.mts), and a database that
// missed one is migrated the first time it is opened after a deploy. The shared database's are in drizzle/, the main one's in drizzle-main/.
export default defineConfig({
  dialect: "postgresql",
  schema: "./src/db/workspace-schema.ts",
  out: "./drizzle-workspace",
});
