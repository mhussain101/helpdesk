import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { NOTE, unsafeStatements } from "./migration-safety";

/** Each schema's migrations, and the last one from before the rule (28 Dec 2026). Never raise these: write a note instead. */
const FOLDERS = { "drizzle-main": 0, drizzle: 28, "drizzle-workspace": 25 };

describe("every migration works with the version of the app before it", () => {
  for (const [folder, last] of Object.entries(FOLDERS)) {
    it(folder, () => {
      const wrong = readdirSync(path.join(process.cwd(), folder))
        .filter((file) => file.endsWith(".sql") && Number(file.slice(0, 4)) > last)
        .flatMap((file) => unsafeStatements(readFileSync(path.join(process.cwd(), folder, file), "utf8")).map((found) => `${folder}/${file}: ${found}`));
      expect(wrong, `Split it over two releases, or say why it is safe above the statement: "-- ${NOTE} <why>" (docs/adr/0012-production-needs-less-watching.md)`).toEqual([]);
    });
  }
});

describe("what could break the previous version", () => {
  it.each([
    ['DROP TABLE "kept" CASCADE;', "removes something"],
    ['ALTER TABLE "workspace" DROP COLUMN "name";', "removes a column"],
    ['ALTER TABLE "ticket" RENAME COLUMN "a" TO "b";', "renames"],
    ['ALTER TABLE "ticket" ALTER COLUMN "a" SET NOT NULL;', "requires a value"],
    ['ALTER TABLE "ticket" ALTER COLUMN "a" SET DATA TYPE integer;', "changes the type"],
    ['ALTER TABLE "ticket" ADD COLUMN "a" text NOT NULL;', "adds a required column"],
    ['ALTER TABLE "ticket" ADD CONSTRAINT "c" CHECK ("ticket"."a" in (\'x\'));', "refuses rows"],
    ['CREATE UNIQUE INDEX "i" ON "ticket" USING btree ("a");', "refuses rows"],
    ['UPDATE "ticket" SET "a" = \'x;y\'; DELETE FROM "ticket";', "deletes rows"],
  ])("%s", (sql, why) => {
    expect(unsafeStatements(sql)).toEqual([expect.stringContaining(why)]);
  });

  it.each([
    ['ALTER TABLE "ticket" ADD COLUMN "a" text;'],
    ['ALTER TABLE "ticket" ADD COLUMN "a" text DEFAULT \'x\' NOT NULL;'],
    ['ALTER TABLE "ticket" ALTER COLUMN "a" DROP NOT NULL;'],
    ['ALTER TABLE "ticket" DROP CONSTRAINT "c";'],
    ['CREATE INDEX "i" ON "ticket" USING btree ("a");'],
    ['CREATE TABLE "cc" ("id" uuid NOT NULL);--> statement-breakpoint\nALTER TABLE "cc" ADD CONSTRAINT "f" FOREIGN KEY ("id") REFERENCES "ticket"("id");--> statement-breakpoint\nCREATE UNIQUE INDEX "u" ON "cc" ("id");'],
    ['ALTER TABLE "ticket" ADD COLUMN "a" uuid;--> statement-breakpoint\nALTER TABLE "ticket" ADD CONSTRAINT "f" FOREIGN KEY ("a") REFERENCES "cc"("id");'],
  ])("not %s", (sql) => {
    expect(unsafeStatements(sql)).toEqual([]);
  });

  it("takes a note with a reason, for its own statement only", () => {
    const drop = 'DROP TABLE "kept";';
    expect(unsafeStatements(`-- ${NOTE} nothing has read it since #123; live since batch 2026-12-28\n${drop}`)).toEqual([]);
    expect(unsafeStatements(`-- ${NOTE}\n${drop}`)).toHaveLength(1);
    expect(unsafeStatements(`-- ${NOTE} unused\n${drop}--> statement-breakpoint\nDROP TABLE "other";`)).toEqual([expect.stringContaining("other")]);
  });
});
