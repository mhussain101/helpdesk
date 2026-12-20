-- Workspace timezone is empty unless the owner chose a place (#8). Workspaces from before sign-up asked got UTC from
-- the old default, and early preview sign-ups could pick UTC: clear every value that isn't a place, the same rule as
-- placeTimezone() in src/features/auth/timezone.ts.
ALTER TABLE "organization" ALTER COLUMN "timezone" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "organization" ALTER COLUMN "timezone" DROP NOT NULL;--> statement-breakpoint
UPDATE "organization" SET "timezone" = NULL
  WHERE "timezone" !~ '^(Africa|America|Antarctica|Arctic|Asia|Atlantic|Australia|Europe|Indian|Pacific)/';
