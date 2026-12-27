CREATE TABLE "signing_up_browser" (
	"secret_hash" text PRIMARY KEY NOT NULL,
	"sign_up_id" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "unfinished_sign_up" (
	"id" text PRIMARY KEY NOT NULL,
	"email" text NOT NULL,
	"password_hash" text NOT NULL,
	"workspace_name" text NOT NULL,
	"timezone" text NOT NULL,
	"link_hash" text,
	"link_expires_at" timestamp with time zone,
	"email_changes" integer DEFAULT 0 NOT NULL,
	"first_submitted_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "signing_up_browser" ADD CONSTRAINT "signing_up_browser_sign_up_id_unfinished_sign_up_id_fk" FOREIGN KEY ("sign_up_id") REFERENCES "public"."unfinished_sign_up"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "signing_up_browser_sign_up_id_idx" ON "signing_up_browser" USING btree ("sign_up_id");--> statement-breakpoint
CREATE INDEX "unfinished_sign_up_email_idx" ON "unfinished_sign_up" USING btree ("email");--> statement-breakpoint
CREATE INDEX "unfinished_sign_up_first_submitted_at_idx" ON "unfinished_sign_up" USING btree ("first_submitted_at");