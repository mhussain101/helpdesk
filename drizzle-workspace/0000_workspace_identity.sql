CREATE TABLE "workspace_identity" (
	"one" boolean PRIMARY KEY DEFAULT true NOT NULL,
	"workspace_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "workspace_identity_one_row" CHECK ("workspace_identity"."one")
);
