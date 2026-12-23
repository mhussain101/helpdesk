ALTER TABLE "message" ALTER COLUMN "customer_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "message" ADD COLUMN "kind" text DEFAULT 'customer' NOT NULL;--> statement-breakpoint
ALTER TABLE "message" ADD CONSTRAINT "message_kind" CHECK ("message"."kind" in ('customer', 'reply', 'note'));--> statement-breakpoint
ALTER TABLE "message" ADD CONSTRAINT "message_customer" CHECK (("message"."kind" = 'customer') = ("message"."customer_id" is not null));