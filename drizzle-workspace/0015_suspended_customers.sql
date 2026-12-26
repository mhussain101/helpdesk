ALTER TABLE "outgoing_email" DROP CONSTRAINT "outgoing_email_state";--> statement-breakpoint
ALTER TABLE "customer" ADD COLUMN "suspended_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "outgoing_email" ADD CONSTRAINT "outgoing_email_state" CHECK ("outgoing_email"."state" in ('sending', 'sent', 'failed', 'limit', 'bounced', 'suspended'));