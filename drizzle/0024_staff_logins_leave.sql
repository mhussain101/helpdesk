CREATE TABLE "verified_staff_email" (
	"email" text NOT NULL,
	"workspace_id" text NOT NULL,
	CONSTRAINT "verified_staff_email_email_workspace_id_pk" PRIMARY KEY("email","workspace_id")
);
--> statement-breakpoint
CREATE TABLE "workspace" (
	"id" text PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"data_region" text NOT NULL,
	"name" text,
	"timezone" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "workspace_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
-- Every workspace so far joins the new list, under the same ID, before anything is made to refer to it.
INSERT INTO "workspace" ("id", "slug", "data_region", "name", "timezone", "created_at")
SELECT "id", "slug", "data_region", "name", "timezone", "created_at" FROM "organization";
--> statement-breakpoint
ALTER TABLE "kept_sign_up_form" DROP CONSTRAINT "kept_sign_up_form_organization_id_organization_id_fk";
--> statement-breakpoint
ALTER TABLE "subdomain_change" DROP CONSTRAINT "subdomain_change_workspace_id_organization_id_fk";
--> statement-breakpoint
ALTER TABLE "workspace_database" DROP CONSTRAINT "workspace_database_workspace_id_organization_id_fk";
--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "workspace_id" text;--> statement-breakpoint
ALTER TABLE "verified_staff_email" ADD CONSTRAINT "verified_staff_email_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspace"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "kept_sign_up_form" ADD CONSTRAINT "kept_sign_up_form_organization_id_workspace_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."workspace"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "subdomain_change" ADD CONSTRAINT "subdomain_change_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspace"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user" ADD CONSTRAINT "user_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspace"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workspace_database" ADD CONSTRAINT "workspace_database_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspace"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
-- An unfinished sign-up holds its workspace directly. Verified logins stay as they were, for the move (#220).
UPDATE "user" SET "workspace_id" = "member"."organization_id" FROM "member"
WHERE "member"."user_id" = "user"."id" AND "user"."email_verified" = false;
