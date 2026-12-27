CREATE TABLE "reminder_press_by_ip" (
	"scrambled_ip" text PRIMARY KEY NOT NULL,
	"presses" integer NOT NULL,
	"window_started_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "subdomain_change" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "subdomain_change_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"workspace_id" text NOT NULL,
	"old_subdomain" text NOT NULL,
	"changed_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "workspace" (
	"id" text PRIMARY KEY NOT NULL,
	"subdomain" text NOT NULL,
	"data_region" text NOT NULL,
	"database_name" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "workspace_subdomain_unique" UNIQUE("subdomain"),
	CONSTRAINT "workspace_database_name_unique" UNIQUE("database_name")
);
--> statement-breakpoint
ALTER TABLE "subdomain_change" ADD CONSTRAINT "subdomain_change_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspace"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "subdomain_change_old_subdomain_idx" ON "subdomain_change" USING btree ("old_subdomain");--> statement-breakpoint
CREATE INDEX "subdomain_change_workspace_id_idx" ON "subdomain_change" USING btree ("workspace_id");