CREATE TABLE "settings" (
	"one" boolean PRIMARY KEY DEFAULT true NOT NULL,
	"name" text NOT NULL,
	"timezone" text,
	"team_size" text,
	"sender_name" text,
	"powered_by_on_emails" boolean DEFAULT true NOT NULL,
	CONSTRAINT "settings_one_row" CHECK ("settings"."one")
);
