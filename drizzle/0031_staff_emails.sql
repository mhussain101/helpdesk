CREATE TABLE "sent_staff_email" (
	"service_id" text PRIMARY KEY NOT NULL,
	"workspace_id" text NOT NULL,
	"sent_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE INDEX "sent_staff_email_sent_at_idx" ON "sent_staff_email" USING btree ("sent_at");