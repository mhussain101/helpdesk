CREATE TABLE "subdomain_reminder_press_by_ip" (
	"ip" text PRIMARY KEY NOT NULL,
	"presses" integer NOT NULL,
	"window_started_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "subdomain_reminder_sent" (
	"email" text PRIMARY KEY NOT NULL,
	"sent_at" timestamp with time zone[] DEFAULT '{}' NOT NULL
);
