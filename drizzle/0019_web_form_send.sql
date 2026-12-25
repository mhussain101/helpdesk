CREATE TABLE "web_form_send_by_ip" (
	"ip" text PRIMARY KEY NOT NULL,
	"sends" integer NOT NULL,
	"window_started_at" timestamp with time zone NOT NULL
);
