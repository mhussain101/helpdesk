CREATE TABLE "customer_account" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"account_id" text NOT NULL,
	"provider_id" text NOT NULL,
	"user_id" uuid NOT NULL,
	"access_token" text,
	"refresh_token" text,
	"id_token" text,
	"access_token_expires_at" timestamp with time zone,
	"refresh_token_expires_at" timestamp with time zone,
	"scope" text,
	"password" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "customer_login" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"customer_id" uuid NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"email_verified" boolean NOT NULL,
	"image" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "customer_login_customer_id_unique" UNIQUE("customer_id"),
	CONSTRAINT "customer_login_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "customer_session" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"token" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ip_address" text,
	"user_agent" text,
	"user_id" uuid NOT NULL,
	CONSTRAINT "customer_session_token_unique" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "customer_sign_up" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"first_name" text NOT NULL,
	"surname" text NOT NULL,
	"email" text NOT NULL,
	"password_hash" text NOT NULL,
	"link_hash" text,
	"link_expires_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "customer_sign_up_browser" (
	"secret_hash" text PRIMARY KEY NOT NULL,
	"sign_up_id" uuid NOT NULL,
	"expires_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "customer_verification" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"identifier" text NOT NULL,
	"value" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "email_count" DROP CONSTRAINT "email_count_kind";--> statement-breakpoint
ALTER TABLE "outgoing_email" DROP CONSTRAINT "outgoing_email_kind";--> statement-breakpoint
ALTER TABLE "customer_account" ADD CONSTRAINT "customer_account_user_id_customer_login_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."customer_login"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "customer_login" ADD CONSTRAINT "customer_login_customer_id_customer_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customer"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "customer_session" ADD CONSTRAINT "customer_session_user_id_customer_login_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."customer_login"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "customer_sign_up_browser" ADD CONSTRAINT "customer_sign_up_browser_sign_up_id_customer_sign_up_id_fk" FOREIGN KEY ("sign_up_id") REFERENCES "public"."customer_sign_up"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "customer_account_user_id_idx" ON "customer_account" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "customer_session_user_id_idx" ON "customer_session" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "customer_sign_up_email_idx" ON "customer_sign_up" USING btree ("email");--> statement-breakpoint
CREATE INDEX "customer_sign_up_browser_sign_up_id_idx" ON "customer_sign_up_browser" USING btree ("sign_up_id");--> statement-breakpoint
CREATE INDEX "customer_verification_identifier_idx" ON "customer_verification" USING btree ("identifier");--> statement-breakpoint
-- works-with-previous: allows every kind it did before, and the four about a customer's login besides.
ALTER TABLE "email_count" ADD CONSTRAINT "email_count_kind" CHECK ("email_count"."kind" in ('reply', 'confirm', 'receipt', 'details', 'login_confirm', 'login_exists', 'login_reset', 'login_locked', 'staff', 'account', 'forwarding_test', 'received', 'bounced'));--> statement-breakpoint
-- works-with-previous: allows every kind it did before, and the four about a customer's login besides.
ALTER TABLE "outgoing_email" ADD CONSTRAINT "outgoing_email_kind" CHECK (case "outgoing_email"."kind"
        when 'reply' then "outgoing_email"."ticket_id" is not null and "outgoing_email"."message_id" is not null and "outgoing_email"."held_message_id" is null
        when 'receipt' then "outgoing_email"."ticket_id" is not null and "outgoing_email"."message_id" is null and "outgoing_email"."held_message_id" is null
        when 'confirm' then "outgoing_email"."ticket_id" is null and "outgoing_email"."message_id" is null
        when 'details' then "outgoing_email"."ticket_id" is null and "outgoing_email"."message_id" is null and "outgoing_email"."held_message_id" is null
        else "outgoing_email"."kind" in ('login_confirm', 'login_exists', 'login_reset', 'login_locked') and "outgoing_email"."ticket_id" is null and "outgoing_email"."message_id" is null and "outgoing_email"."held_message_id" is null end);