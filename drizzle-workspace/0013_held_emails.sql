ALTER TABLE "held_message" DROP CONSTRAINT "held_message_reason";--> statement-breakpoint
ALTER TABLE "held_message" ALTER COLUMN "token_hash" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "held_message" ADD COLUMN "email" jsonb;--> statement-breakpoint
ALTER TABLE "held_message" ADD COLUMN "mail_message_id" text;--> statement-breakpoint
CREATE INDEX "message_customer_id_idx" ON "message" USING btree ("customer_id","created_at");--> statement-breakpoint
ALTER TABLE "held_message" ADD CONSTRAINT "held_message_mail_message_id_unique" UNIQUE("mail_message_id");--> statement-breakpoint
ALTER TABLE "held_message" ADD CONSTRAINT "held_message_source" CHECK (case "held_message"."reason"
        when 'unconfirmed' then "held_message"."token_hash" is not null and "held_message"."email" is null and "held_message"."mail_message_id" is null
        else "held_message"."token_hash" is null and "held_message"."email" is not null and "held_message"."mail_message_id" is not null end);--> statement-breakpoint
ALTER TABLE "held_message" ADD CONSTRAINT "held_message_reason" CHECK ("held_message"."reason" in ('unconfirmed', 'delivery_failure', 'automatic_reply', 'own_address', 'staff', 'too_many'));