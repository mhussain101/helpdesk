ALTER TABLE "organization" ADD COLUMN "sender_name" text;--> statement-breakpoint
ALTER TABLE "organization" ADD COLUMN "powered_by_on_emails" boolean DEFAULT true NOT NULL;