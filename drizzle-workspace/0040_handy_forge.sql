ALTER TABLE "customer_login" ADD COLUMN "wrong_passwords" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "customer_login" ADD COLUMN "locked_until" timestamp with time zone;