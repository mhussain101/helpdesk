CREATE TABLE "verification_email" (
	"user_id" text PRIMARY KEY NOT NULL,
	"latest_token_hash" text,
	"sent_at" timestamp with time zone[] DEFAULT '{}' NOT NULL
);
--> statement-breakpoint
ALTER TABLE "verification_email" ADD CONSTRAINT "verification_email_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;