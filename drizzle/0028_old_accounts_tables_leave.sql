-- The logins and workspaces of before #215 and #218, already moved to where they belong now (#220). This deletes them for good.
DROP TABLE "account" CASCADE;--> statement-breakpoint
DROP TABLE "invitation" CASCADE;--> statement-breakpoint
DROP TABLE "member" CASCADE;--> statement-breakpoint
DROP TABLE "subdomain_change" CASCADE;--> statement-breakpoint
DROP TABLE "workspace_database" CASCADE;--> statement-breakpoint
DROP TABLE "workspace" CASCADE;--> statement-breakpoint
DROP TABLE "organization" CASCADE;--> statement-breakpoint
DROP TABLE "session" CASCADE;--> statement-breakpoint
DROP TABLE "sign_in_event" CASCADE;--> statement-breakpoint
DROP TABLE "sign_in_handover" CASCADE;--> statement-breakpoint
DROP TABLE "user" CASCADE;--> statement-breakpoint
DROP TABLE "verification" CASCADE;