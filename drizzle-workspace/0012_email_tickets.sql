ALTER TABLE "ticket" DROP CONSTRAINT "ticket_source";--> statement-breakpoint
ALTER TABLE "message" ADD COLUMN "mail_message_id" text;--> statement-breakpoint
ALTER TABLE "message" ADD CONSTRAINT "message_mail_message_id_unique" UNIQUE("mail_message_id");--> statement-breakpoint
ALTER TABLE "ticket" ADD CONSTRAINT "ticket_source" CHECK ("ticket"."source" in ('staff', 'web_form', 'email'));