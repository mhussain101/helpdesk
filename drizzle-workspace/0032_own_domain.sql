CREATE TABLE "own_domain" (
	"one" boolean PRIMARY KEY DEFAULT true NOT NULL,
	"domain" text NOT NULL,
	"records" jsonb NOT NULL,
	"has_dmarc" boolean,
	"verified" boolean DEFAULT false NOT NULL,
	"prove_by" timestamp with time zone,
	"checked_at" timestamp with time zone,
	CONSTRAINT "own_domain_one_row" CHECK ("own_domain"."one")
);
