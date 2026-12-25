CREATE TABLE "held_message" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"reason" text NOT NULL,
	"sender_name" text NOT NULL,
	"sender_email" text NOT NULL,
	"subject" text NOT NULL,
	"body" text NOT NULL,
	"token_hash" text NOT NULL,
	"late_token_hash" text,
	"ticket_id" uuid,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	CONSTRAINT "held_message_token_hash_unique" UNIQUE("token_hash"),
	CONSTRAINT "held_message_late_token_hash_unique" UNIQUE("late_token_hash"),
	CONSTRAINT "held_message_reason" CHECK ("held_message"."reason" in ('unconfirmed'))
);
--> statement-breakpoint
ALTER TABLE "outgoing_email" ALTER COLUMN "ticket_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "outgoing_email" ALTER COLUMN "message_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "outgoing_email" ADD COLUMN "kind" text DEFAULT 'reply' NOT NULL;--> statement-breakpoint
ALTER TABLE "outgoing_email" ADD COLUMN "held_message_id" uuid;--> statement-breakpoint
ALTER TABLE "ticket" ADD COLUMN "source" text DEFAULT 'staff' NOT NULL;--> statement-breakpoint
ALTER TABLE "ticket_event" ADD COLUMN "customer_id" uuid;--> statement-breakpoint
ALTER TABLE "held_message" ADD CONSTRAINT "held_message_ticket_id_ticket_id_fk" FOREIGN KEY ("ticket_id") REFERENCES "public"."ticket"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "held_message_ticket_id_idx" ON "held_message" USING btree ("ticket_id");--> statement-breakpoint
ALTER TABLE "outgoing_email" ADD CONSTRAINT "outgoing_email_held_message_id_held_message_id_fk" FOREIGN KEY ("held_message_id") REFERENCES "public"."held_message"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ticket_event" ADD CONSTRAINT "ticket_event_customer_id_customer_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customer"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "outgoing_email" ADD CONSTRAINT "outgoing_email_held_message_id_unique" UNIQUE("held_message_id");--> statement-breakpoint
ALTER TABLE "outgoing_email" ADD CONSTRAINT "outgoing_email_kind" CHECK (case "outgoing_email"."kind"
        when 'reply' then "outgoing_email"."ticket_id" is not null and "outgoing_email"."message_id" is not null and "outgoing_email"."held_message_id" is null
        when 'receipt' then "outgoing_email"."ticket_id" is not null and "outgoing_email"."message_id" is null and "outgoing_email"."held_message_id" is null
        when 'confirm' then "outgoing_email"."ticket_id" is null and "outgoing_email"."message_id" is null and "outgoing_email"."held_message_id" is not null
        else false end);--> statement-breakpoint
ALTER TABLE "ticket" ADD CONSTRAINT "ticket_source" CHECK ("ticket"."source" in ('staff', 'web_form'));