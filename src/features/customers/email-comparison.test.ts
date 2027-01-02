// "The same email in another case is the same customer" (docs/requirements/customers.md, "Customer records") is written once (#496): hasEmail().
// This reads the source for a query that lowers a customer's email anywhere else.
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const USE_CUSTOMERS =
  "Don't lower a customer's email in a query: use hasEmail(address) from @/features/customers/customers as the condition, or customerWithEmail() there to find the customer. " +
  "If it isn't a customer's email, add its table to NOT_CUSTOMERS here";

/** Tables whose email isn't a customer's. Any other is taken for one, whatever the query calls the table. */
const NOT_CUSTOMERS = ["user"];

const CUSTOMERS = "src/features/customers/customers.ts";
/** The unique index, declared on the same form. */
const SCHEMA = "src/db/workspace-schema.ts";
const SAMPLE = "src/features/customers/email-comparison.wrong.ts";

// An email as the first thing lowered, so not the sort by name, which has the name first. Either a column put into the SQL, or one written in it,
// in any brackets or trim(). A column that was put in a variable first isn't seen.
const LOWERED = /\blower\s*\((?:[\s(]|\w+\s*\(|(?:both|leading|trailing|from)\s)*(?:\$\{\s*(?:\w+\.)*(\w+)\.email\s*\}|(?:(?:"?\w+"?\.)*"?(\w+)"?\.)?"?email\b)/gi;

/** The lines on which a query lowers a customer's email. */
const loweredOn = (source: string): number[] =>
  [...source.matchAll(LOWERED)].filter(([, column, written]) => !NOT_CUSTOMERS.includes(column ?? written)).map(({ index }) => source.slice(0, index).split("\n").length);

const read = (file: string) => readFileSync(path.join(process.cwd(), file), "utf8");

describe("a customer's email is compared ignoring case", () => {
  it("nowhere but in customers", () => {
    const files = ["src", "scripts", "e2e"].flatMap((folder) =>
      readdirSync(path.join(process.cwd(), folder), { recursive: true, encoding: "utf8" }).map((file) => path.posix.join(folder, file.split(path.sep).join("/"))),
    );
    const found = files
      .filter((file) => /\.[mc]?tsx?$/.test(file) && ![CUSTOMERS, SCHEMA, SAMPLE].includes(file))
      .flatMap((file) => loweredOn(read(file)).map((line) => `${file}:${line}`));
    expect(found, USE_CUSTOMERS).toEqual([]);
  });

  it("once there, and once where the unique index is declared", () => {
    expect(loweredOn(read(CUSTOMERS)), USE_CUSTOMERS).toHaveLength(1);
    expect(loweredOn(read(SCHEMA)), USE_CUSTOMERS).toHaveLength(1);
  });

  it("and the check refuses each line of the sample that is wrong, and no other", () => {
    const sample = read(SAMPLE);
    const wrong = sample.split("\n").flatMap((line, i) => (line.trim().startsWith("// Refused:") ? [i + 2] : []));
    expect(wrong).toHaveLength(11);
    expect(loweredOn(sample)).toEqual(wrong);
  });
});
