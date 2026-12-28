CREATE TABLE "held_file" (
	"id" uuid PRIMARY KEY NOT NULL,
	"held_message_id" uuid NOT NULL,
	"name" text NOT NULL,
	"type" text NOT NULL,
	"size" integer NOT NULL,
	"seq" integer GENERATED ALWAYS AS IDENTITY (sequence name "held_file_seq_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1)
);
--> statement-breakpoint
ALTER TABLE "message" ADD COLUMN "left_out" jsonb;--> statement-breakpoint
ALTER TABLE "held_file" ADD CONSTRAINT "held_file_held_message_id_held_message_id_fk" FOREIGN KEY ("held_message_id") REFERENCES "public"."held_message"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "held_file_held_message_id_idx" ON "held_file" USING btree ("held_message_id");