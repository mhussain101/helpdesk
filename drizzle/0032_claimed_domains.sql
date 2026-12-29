CREATE TABLE "claimed_domain" (
	"domain" text PRIMARY KEY NOT NULL,
	"workspace_id" text NOT NULL,
	"claimed_at" timestamp with time zone NOT NULL
);
