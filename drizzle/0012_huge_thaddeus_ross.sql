CREATE TABLE "kept_sign_up_form" (
	"pending_verification_id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"password_hash" text NOT NULL,
	"email_changes" integer DEFAULT 0 NOT NULL,
	"shown_email" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "kept_sign_up_form_organization_id_unique" UNIQUE("organization_id")
);
--> statement-breakpoint
ALTER TABLE "kept_sign_up_form" ADD CONSTRAINT "kept_sign_up_form_pending_verification_id_pending_verification_id_fk" FOREIGN KEY ("pending_verification_id") REFERENCES "public"."pending_verification"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "kept_sign_up_form" ADD CONSTRAINT "kept_sign_up_form_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;