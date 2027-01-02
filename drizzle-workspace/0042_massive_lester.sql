ALTER TABLE "ticket" DROP CONSTRAINT "ticket_source";--> statement-breakpoint
ALTER TABLE "held_message" ADD COLUMN "answers_ticket_id" uuid;--> statement-breakpoint
ALTER TABLE "held_message" ADD CONSTRAINT "held_message_answers_ticket_id_ticket_id_fk" FOREIGN KEY ("answers_ticket_id") REFERENCES "public"."ticket"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "held_message_answers_ticket_id_idx" ON "held_message" USING btree ("answers_ticket_id");--> statement-breakpoint
-- works-with-previous: allows every source it did before, and the portal besides.
ALTER TABLE "ticket" ADD CONSTRAINT "ticket_source" CHECK ("ticket"."source" in ('staff', 'web_form', 'email', 'portal'));