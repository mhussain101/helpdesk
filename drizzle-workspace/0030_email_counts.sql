CREATE TABLE "email_count" (
	"day" date NOT NULL,
	"kind" text NOT NULL,
	"emails" integer NOT NULL,
	CONSTRAINT "email_count_day_kind_pk" PRIMARY KEY("day","kind"),
	CONSTRAINT "email_count_kind" CHECK ("email_count"."kind" in ('reply', 'confirm', 'receipt', 'details', 'staff', 'account', 'forwarding_test', 'received', 'bounced'))
);
