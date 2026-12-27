ALTER TABLE "held_message" DROP CONSTRAINT "held_message_reason";--> statement-breakpoint
ALTER TABLE "held_message" DROP CONSTRAINT "held_message_source";--> statement-breakpoint
ALTER TABLE "held_message" ADD COLUMN "suspended_customer_id" uuid;--> statement-breakpoint
ALTER TABLE "held_message" ADD CONSTRAINT "held_message_suspended_customer_id_customer_id_fk" FOREIGN KEY ("suspended_customer_id") REFERENCES "public"."customer"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "held_message_suspended_customer_id_idx" ON "held_message" USING btree ("suspended_customer_id");--> statement-breakpoint
ALTER TABLE "held_message" ADD CONSTRAINT "held_message_suspended" CHECK (("held_message"."reason" = 'suspended_customer') = ("held_message"."suspended_customer_id" is not null));--> statement-breakpoint
ALTER TABLE "held_message" ADD CONSTRAINT "held_message_reason" CHECK ("held_message"."reason" in ('unconfirmed', 'delivery_failure', 'automatic_reply', 'own_address', 'staff', 'suspended_customer', 'too_many'));--> statement-breakpoint
ALTER TABLE "held_message" ADD CONSTRAINT "held_message_source" CHECK (case "held_message"."reason"
        when 'unconfirmed' then "held_message"."token_hash" is not null and "held_message"."email" is null and "held_message"."mail_message_id" is null
        when 'suspended_customer' then ("held_message"."email" is null) = ("held_message"."mail_message_id" is null) and ("held_message"."token_hash" is null or "held_message"."email" is null)
        else "held_message"."token_hash" is null and "held_message"."email" is not null and "held_message"."mail_message_id" is not null end);