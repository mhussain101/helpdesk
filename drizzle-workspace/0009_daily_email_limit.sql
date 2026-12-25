ALTER TABLE "outgoing_email" DROP CONSTRAINT "outgoing_email_state";--> statement-breakpoint
ALTER TABLE "outgoing_email" ADD COLUMN "attempted_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL;--> statement-breakpoint
UPDATE "outgoing_email" SET "attempted_at" = "updated_at";--> statement-breakpoint
CREATE INDEX "outgoing_email_attempted_at_idx" ON "outgoing_email" USING btree ("attempted_at");--> statement-breakpoint
ALTER TABLE "outgoing_email" ADD CONSTRAINT "outgoing_email_state" CHECK ("outgoing_email"."state" in ('sending', 'sent', 'failed', 'limit'));