CREATE TABLE "holding_page_press_by_ip" (
	"ip" text PRIMARY KEY NOT NULL,
	"presses" integer NOT NULL,
	"window_started_at" timestamp with time zone NOT NULL
);
