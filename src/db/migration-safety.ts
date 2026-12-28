// A migration must work with the version of the app before it (ADR-0012). Vercel migrates the databases while that version is
// still live, up to its going-live check, and a rollback brings it back onto the migrated databases. migration-safety.test.ts
// checks every new migration with this.

/** Written above a statement that looks risky but isn't: `-- works-with-previous: <why>`. */
export const NOTE = "works-with-previous:";

const RISKS: [RegExp, string][] = [
  [/^\s*(DROP\s+(TABLE|SCHEMA|TYPE|VIEW|SEQUENCE)|TRUNCATE)\b/i, "removes something the previous version may use"],
  [/^\s*DELETE\s+FROM\b/i, "deletes rows the previous version may use"],
  [/\bDROP\s+COLUMN\b/i, "removes a column the previous version may use"],
  [/\bDROP\s+DEFAULT\b/i, "removes a default the previous version may rely on"],
  [/\bRENAME\b/i, "renames something the previous version may use"],
  [/\bSET\s+NOT\s+NULL\b/i, "requires a value the previous version may not write"],
  [/\bALTER\s+COLUMN\b[\s\S]*\bTYPE\b/i, "changes the type of a column the previous version may use"],
];

/** What in this migration could break the previous version, one line for each statement without a note. */
export function unsafeStatements(migration: string): string[] {
  const statements = migration.split("--> statement-breakpoint").flatMap((part) => splitStatements(part));
  const code = (statement: string) => statement.replace(/^\s*--.*$/gm, "").trim();
  const created = new Set(statements.flatMap((s) => code(s).match(/^CREATE TABLE (?:IF NOT EXISTS )?"([^"]+)"/i)?.[1] ?? []));
  const added = new Set(statements.flatMap((s) => { const m = code(s).match(/^ALTER TABLE "([^"]+)" ADD COLUMN "([^"]+)"/i); return m ? [`${m[1]}.${m[2]}`] : []; }));

  return statements.flatMap((statement) => {
    const sql = code(statement);
    const noted = statement.match(/^[ \t]*--[ \t]*works-with-previous:[ \t]*\S/m);
    if (!sql || noted) return [];
    const table = sql.match(/^ALTER TABLE "([^"]+)"/i)?.[1] ?? sql.match(/^CREATE UNIQUE INDEX [\s\S]*? ON "([^"]+)"/i)?.[1];
    if (table && created.has(table)) return []; // The previous version doesn't know the table.
    const risk = RISKS.find(([pattern]) => pattern.test(sql))?.[1] ?? newRequirement(sql, table, added);
    return risk ? [`${sql.split("\n")[0].slice(0, 120)}: ${risk}`] : [];
  });
}

function newRequirement(sql: string, table: string | undefined, added: Set<string>): string | null {
  if (/\bADD COLUMN\b/i.test(sql) && /\bNOT NULL\b/i.test(sql) && !/\bDEFAULT\b|\bGENERATED\b/i.test(sql)) return "adds a required column the previous version doesn't write";
  if (/^CREATE UNIQUE INDEX\b/i.test(sql)) return "refuses rows the previous version may write";
  if (/\bADD CONSTRAINT\b/i.test(sql)) {
    const column = sql.match(/FOREIGN KEY \("([^"]+)"\)/i)?.[1];
    if (column && added.has(`${table}.${column}`)) return null; // A new column, which the previous version leaves empty.
    return "refuses rows the previous version may write";
  }
  return null;
}

/** By semicolon, which a custom migration may use without Drizzle's breakpoints. Not inside quotes or $$ … $$. */
function splitStatements(part: string): string[] {
  const pieces = part.match(/(?:--[^\n]*(?:\n|$)|'(?:[^']|'')*'|\$\$[\s\S]*?\$\$|[^;])+/g) ?? [];
  return pieces.filter((piece) => piece.trim() !== "");
}
