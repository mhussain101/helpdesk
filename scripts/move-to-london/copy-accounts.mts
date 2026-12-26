// Copies the accounts database, table for table, into an empty one (#184): logins, sessions, workspaces, sign-in
// history and the map from workspace to database. run.mts is the command; docs/runbooks/184-move-to-london.md is the guide.
import { getTableColumns, is, sql, type SQL } from "drizzle-orm";
import { getTableConfig, PgTable } from "drizzle-orm/pg-core";
import type { Db } from "../../src/db/client.ts";
import * as schema from "../../src/db/schema.ts";

export type TableCount = { table: string; from: number; to: number };

type Reader = Pick<Db, "execute">;

const nameOf = (table: PgTable) => getTableConfig(table).name;

async function firstRow<T>(db: Reader, query: SQL): Promise<T> {
  return ((await db.execute(query)) as unknown as { rows: T[] }).rows[0];
}

/** The accounts database's tables, each after the ones its rows refer to. */
function tablesInOrder(): PgTable[] {
  const ordered = new Set<PgTable>();
  const add = (table: PgTable) => {
    if (ordered.has(table)) return;
    for (const key of getTableConfig(table).foreignKeys) add(key.reference().foreignTable);
    ordered.add(table);
  };
  for (const table of Object.values(schema)) if (is(table, PgTable)) add(table);
  return [...ordered];
}

const countOf = async (db: Reader, table: PgTable) => (await firstRow<{ n: number }>(db, sql`select count(*)::int as n from ${table}`)).n;

const exists = async (db: Reader, table: string) =>
  (await firstRow<{ found: boolean }>(db, sql`select to_regclass(${table}) is not null as found`)).found;

async function refuseIfFilled(to: Reader) {
  if ((await exists(to, 'public."user"')) && (await countOf(to, schema.user)) > 0) {
    throw new Error("The database to copy into already has logins. Nothing was changed.");
  }
}

/** Which migrations a database has had. */
async function versionOf(db: Reader): Promise<string | null> {
  if (!(await exists(db, "drizzle.__drizzle_migrations"))) return null;
  return (await firstRow<{ version: string | null }>(db, sql`select string_agg(hash, ',' order by created_at) as version from drizzle.__drizzle_migrations`)).version;
}

/** Numbers the next row after the copied ones, in a table that numbers its own rows. */
async function continueNumbering(to: Reader, table: PgTable) {
  for (const column of Object.values(getTableColumns(table))) {
    if (!column.generatedIdentity) continue;
    await to.execute(
      sql`select setval(pg_get_serial_sequence(${`"${nameOf(table)}"`}, ${column.name}), coalesce(max(${column}), 1), max(${column}) is not null) from ${table}`,
    );
  }
}

/**
 * Copies from into to and returns each table's row count on both sides. All of it is copied or none. from is only
 * ever read. migrateTo makes to's tables, once it is known to have no logins.
 */
export async function copyAccounts({ from, to, migrateTo }: { from: Db; to: Db; migrateTo: () => Promise<void> }): Promise<TableCount[]> {
  await refuseIfFilled(to);
  await migrateTo();
  return from.transaction(
    (source) =>
      to.transaction(async (target) => {
        await refuseIfFilled(target);
        if ((await versionOf(source)) !== (await versionOf(target))) {
          throw new Error("The database to copy from isn't on the same version as this checkout. Check out the commit that is on production, then run the copy again.");
        }
        const counts: TableCount[] = [];
        for (const table of tablesInOrder()) {
          // As JSON text written and read by Postgres itself: JavaScript's dates would drop the microseconds.
          const { rows } = await firstRow<{ rows: string | null }>(source, sql`select json_agg(t)::text as rows from ${table} t`);
          if (rows) await target.execute(sql`insert into ${table} overriding system value select * from json_populate_recordset(null::${table}, ${rows}::json)`);
          await continueNumbering(target, table);
          const count = { table: nameOf(table), from: await countOf(source, table), to: await countOf(target, table) };
          if (count.from !== count.to) throw new Error(`${count.table} has ${count.from} rows but ${count.to} after the copy. Nothing was copied.`);
          counts.push(count);
        }
        return counts;
      }),
    { isolationLevel: "repeatable read", accessMode: "read only" },
  );
}
