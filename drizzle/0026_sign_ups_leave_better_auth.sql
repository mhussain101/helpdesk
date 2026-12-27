ALTER TABLE "kept_sign_up_form" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "pending_verification" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "verification_email" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
DROP TABLE "kept_sign_up_form" CASCADE;--> statement-breakpoint
DROP TABLE "pending_verification" CASCADE;--> statement-breakpoint
DROP TABLE "verification_email" CASCADE;--> statement-breakpoint
ALTER TABLE "user" DROP CONSTRAINT "user_workspace_id_workspace_id_fk";
--> statement-breakpoint
ALTER TABLE "user" DROP COLUMN "workspace_id";--> statement-breakpoint
ALTER TABLE "workspace" DROP COLUMN "name";--> statement-breakpoint
ALTER TABLE "workspace" DROP COLUMN "timezone";