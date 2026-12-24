CREATE TABLE "outgoing_email" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"ticket_id" uuid NOT NULL,
	"message_id" uuid NOT NULL,
	"to" text NOT NULL,
	"mail_message_id" text NOT NULL,
	"service_id" text,
	"state" text DEFAULT 'sending' NOT NULL,
	"attempt" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
	CONSTRAINT "outgoing_email_message_id_unique" UNIQUE("message_id"),
	CONSTRAINT "outgoing_email_mail_message_id_unique" UNIQUE("mail_message_id"),
	CONSTRAINT "outgoing_email_state" CHECK ("outgoing_email"."state" in ('sending', 'sent', 'failed'))
);
--> statement-breakpoint
ALTER TABLE "outgoing_email" ADD CONSTRAINT "outgoing_email_ticket_id_ticket_id_fk" FOREIGN KEY ("ticket_id") REFERENCES "public"."ticket"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "outgoing_email" ADD CONSTRAINT "outgoing_email_message_id_message_id_fk" FOREIGN KEY ("message_id") REFERENCES "public"."message"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "outgoing_email_ticket_id_idx" ON "outgoing_email" USING btree ("ticket_id");