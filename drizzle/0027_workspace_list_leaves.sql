ALTER TABLE "subdomain_reminder_press_by_ip" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
DROP TABLE "subdomain_reminder_press_by_ip" CASCADE;--> statement-breakpoint
ALTER TABLE "verified_staff_email" DROP CONSTRAINT "verified_staff_email_workspace_id_workspace_id_fk";
