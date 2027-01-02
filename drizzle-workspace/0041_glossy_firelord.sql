CREATE TABLE "customer_resend_press_by_ip" (
	"ip" text PRIMARY KEY NOT NULL,
	"presses" integer NOT NULL,
	"window_started_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "customer_sign_up_emails" (
	"email" text PRIMARY KEY NOT NULL,
	"sent_at" timestamp with time zone[] NOT NULL
);
