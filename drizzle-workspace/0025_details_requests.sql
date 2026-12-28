ALTER TABLE "outgoing_email" DROP CONSTRAINT "outgoing_email_kind";--> statement-breakpoint
ALTER TABLE "customer" ADD COLUMN "known_email" text;--> statement-breakpoint
ALTER TABLE "outgoing_email" ADD COLUMN "customer_id" uuid;--> statement-breakpoint
ALTER TABLE "outgoing_email" ADD COLUMN "details_token_hash" text;--> statement-breakpoint
ALTER TABLE "outgoing_email" ADD CONSTRAINT "outgoing_email_customer_id_customer_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customer"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "outgoing_email_customer_id_idx" ON "outgoing_email" USING btree ("customer_id");--> statement-breakpoint
ALTER TABLE "outgoing_email" ADD CONSTRAINT "outgoing_email_details_token_hash_unique" UNIQUE("details_token_hash");--> statement-breakpoint
ALTER TABLE "outgoing_email" ADD CONSTRAINT "outgoing_email_details" CHECK (("outgoing_email"."kind" = 'details') = ("outgoing_email"."customer_id" is not null) and ("outgoing_email"."kind" = 'details' or "outgoing_email"."details_token_hash" is null));--> statement-breakpoint
ALTER TABLE "outgoing_email" ADD CONSTRAINT "outgoing_email_kind" CHECK (case "outgoing_email"."kind"
        when 'reply' then "outgoing_email"."ticket_id" is not null and "outgoing_email"."message_id" is not null and "outgoing_email"."held_message_id" is null
        when 'receipt' then "outgoing_email"."ticket_id" is not null and "outgoing_email"."message_id" is null and "outgoing_email"."held_message_id" is null
        when 'confirm' then "outgoing_email"."ticket_id" is null and "outgoing_email"."message_id" is null
        when 'details' then "outgoing_email"."ticket_id" is null and "outgoing_email"."message_id" is null and "outgoing_email"."held_message_id" is null
        else false end);--> statement-breakpoint
-- Customers who had written before this was remembered: their email made or joined a ticket, or they opened a web form link
-- (not one the owner let through). A ticket moved to another customer says nothing: its messages may be someone else's.
UPDATE "customer" SET "known_email" = lower("email") WHERE EXISTS (
	SELECT 1 FROM "message" JOIN "ticket" ON "ticket"."id" = "message"."ticket_id"
	WHERE "message"."customer_id" = "customer"."id"
		AND ("message"."mail_message_id" IS NOT NULL OR ("ticket"."source" = 'web_form' AND NOT EXISTS (
			SELECT 1 FROM "ticket_event" WHERE "ticket_event"."ticket_id" = "ticket"."id" AND "ticket_event"."kind" = 'let_through')))
		AND NOT EXISTS (SELECT 1 FROM "ticket_event" WHERE "ticket_event"."ticket_id" = "ticket"."id" AND "ticket_event"."field" = 'customer')
);
