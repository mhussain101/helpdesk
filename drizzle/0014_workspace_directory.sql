CREATE TABLE "workspace_database" (
	"workspace_id" text PRIMARY KEY NOT NULL,
	"region" text NOT NULL,
	"database_name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "workspace_database_database_name_unique" UNIQUE("database_name")
);
--> statement-breakpoint
ALTER TABLE "workspace_database" ADD CONSTRAINT "workspace_database_workspace_id_organization_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."organization"("id") ON DELETE no action ON UPDATE no action;