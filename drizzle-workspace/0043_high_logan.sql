CREATE TABLE "customer_reset_press_by_ip" (
	"ip" text PRIMARY KEY NOT NULL,
	"presses" integer NOT NULL,
	"window_started_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "staff_reset_press_by_ip" (
	"ip" text PRIMARY KEY NOT NULL,
	"presses" integer NOT NULL,
	"window_started_at" timestamp with time zone NOT NULL
);
