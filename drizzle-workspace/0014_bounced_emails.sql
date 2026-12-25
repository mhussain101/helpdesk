ALTER TABLE "outgoing_email" DROP CONSTRAINT "outgoing_email_state";--> statement-breakpoint
CREATE INDEX "outgoing_email_service_id_idx" ON "outgoing_email" USING btree ("service_id");--> statement-breakpoint
ALTER TABLE "outgoing_email" ADD CONSTRAINT "outgoing_email_state" CHECK ("outgoing_email"."state" in ('sending', 'sent', 'failed', 'limit', 'bounced'));