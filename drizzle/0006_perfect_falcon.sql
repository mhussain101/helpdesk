-- The workspace's timezone (#8). Written to be safe on this branch's preview database, which ran an earlier
-- 0005 that already added the timezone column. Because that earlier 0005 is newer than main's 0005 (lockout,
-- #11), the migrator skips main's 0005 there, so its two columns are added here too. Elsewhere 0005 has added
-- them already and those two lines do nothing.
ALTER TABLE "organization" ADD COLUMN IF NOT EXISTS "timezone" text DEFAULT 'UTC' NOT NULL;--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN IF NOT EXISTS "failed_sign_ins" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN IF NOT EXISTS "locked_until" timestamp with time zone;
