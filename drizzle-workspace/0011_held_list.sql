ALTER TABLE "outgoing_email" DROP CONSTRAINT "outgoing_email_kind";--> statement-breakpoint
ALTER TABLE "outgoing_email" DROP CONSTRAINT "outgoing_email_held_message_id_held_message_id_fk";
--> statement-breakpoint
ALTER TABLE "outgoing_email" ADD CONSTRAINT "outgoing_email_held_message_id_held_message_id_fk" FOREIGN KEY ("held_message_id") REFERENCES "public"."held_message"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "outgoing_email" ADD CONSTRAINT "outgoing_email_kind" CHECK (case "outgoing_email"."kind"
        when 'reply' then "outgoing_email"."ticket_id" is not null and "outgoing_email"."message_id" is not null and "outgoing_email"."held_message_id" is null
        when 'receipt' then "outgoing_email"."ticket_id" is not null and "outgoing_email"."message_id" is null and "outgoing_email"."held_message_id" is null
        when 'confirm' then "outgoing_email"."ticket_id" is null and "outgoing_email"."message_id" is null
        else false end);