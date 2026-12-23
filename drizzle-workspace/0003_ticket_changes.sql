ALTER TABLE "ticket_event" ADD COLUMN "seq" integer NOT NULL GENERATED ALWAYS AS IDENTITY (sequence name "ticket_event_seq_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1);--> statement-breakpoint
ALTER TABLE "ticket_event" ADD COLUMN "field" text;--> statement-breakpoint
ALTER TABLE "ticket_event" ADD COLUMN "from_value" text;--> statement-breakpoint
ALTER TABLE "ticket_event" ADD COLUMN "to_value" text;