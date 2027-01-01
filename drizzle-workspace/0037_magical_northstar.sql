ALTER TABLE "customer_login" ADD COLUMN "sign_up_link_hash" text;--> statement-breakpoint
ALTER TABLE "customer_login" ADD COLUMN "sign_up_link_expires_at" timestamp with time zone;