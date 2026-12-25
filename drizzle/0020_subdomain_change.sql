CREATE TABLE "subdomain_change" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "subdomain_change_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"workspace_id" text NOT NULL,
	"old_subdomain" text NOT NULL,
	"changed_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "subdomain_change" ADD CONSTRAINT "subdomain_change_workspace_id_organization_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "subdomain_change_old_subdomain_idx" ON "subdomain_change" USING btree ("old_subdomain");--> statement-breakpoint
CREATE INDEX "subdomain_change_workspace_id_idx" ON "subdomain_change" USING btree ("workspace_id");