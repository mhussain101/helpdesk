ALTER TABLE "message" ALTER COLUMN "added_by" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "ticket" ALTER COLUMN "created_by" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "ticket_event" ALTER COLUMN "actor_id" DROP NOT NULL;