CREATE TABLE "emails_sent_to_address" (
	"email" text PRIMARY KEY NOT NULL,
	"sent_at" timestamp with time zone[] DEFAULT '{}' NOT NULL
);
--> statement-breakpoint
ALTER TABLE "verification_email" ADD COLUMN "email_changes" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "verification_email" ADD COLUMN "shown_email" text;--> statement-breakpoint
-- #42: the emails sent in the last 24 hours move from per person to per address. A person's sends all went to
-- their own address (verification or "You already have an account"), so they carry over to it.
INSERT INTO "emails_sent_to_address" ("email", "sent_at")
SELECT lower(u."email"), v."sent_at" FROM "verification_email" v JOIN "user" u ON u."id" = v."user_id"
ON CONFLICT ("email") DO NOTHING;
