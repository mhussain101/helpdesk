// The one-off move of the logins from before #215 out of the shared tables they were in, each into its own workspace's
// database (#220, baseline §1m). run.mts is the command; docs/runbooks/220-move-test-logins.md is the guide. #221 removes it.
//
// The old tables, in the first region's database, are only read. A workspace is recorded in the main database last, once
// everything of it is in place (provision() in src/db/workspaces.ts). So a run that fails part way is simply run again: it
// skips the workspaces that are done, and nobody can have used the others yet.
// Not moved: sessions, so everyone signs in again once; and unfinished sign-ups, whose subdomains are therefore free.
import { and, asc, eq, inArray, isNotNull, sql } from "drizzle-orm";
import type { PgTable } from "drizzle-orm/pg-core";
import type { MainDb, RegionDb, RegionDbs } from "../../src/db/client.ts";
import { subdomainChange, workspaceList } from "../../src/db/main-schema.ts";
import * as old from "../../src/db/schema.ts";
import * as own from "../../src/db/workspace-schema.ts";
import type { WorkspaceDb, WorkspaceDirectory } from "../../src/db/workspaces.ts";
import { FIRST_REGION, REGIONS } from "../../src/lib/regions.ts";

/** Rows in the old tables that belong to a verified login, and how many of those are now where they should be. */
export type Count = { what: string; old: number; moved: number };
/** unfinishedSignUps: how many the old tables hold, which stay behind. */
export type MoveResult = { counts: Count[]; unfinishedSignUps: number };

type Deps = { main: MainDb; regionDbs: RegionDbs; workspaces: WorkspaceDirectory };
type OldWorkspace = typeof old.organization.$inferSelect;
type Reader = Pick<RegionDb, "execute">;

/** What Postgres said. Drizzle's own message repeats the whole query, logins included. */
export const reasonOf = (error: unknown) => {
  const { message, cause } = error as Error & { cause?: Error };
  return cause?.message ?? message;
};

export async function moveTestLogins({ main, regionDbs, workspaces }: Deps): Promise<MoveResult> {
  await refuseUnlessReady({ main, regionDbs });
  const from = await regionDbs(FIRST_REGION);
  const toMove = await workspacesToMove(from);
  if (toMove.length === 0) throw new Error("No verified login in the old tables. Are the connections the right way round? Nothing was changed.");
  await refuseTakenSubdomains({ main, from }, toMove);
  for (const workspace of toMove) await moveWorkspace({ main, regionDbs, workspaces, from }, workspace);
  return {
    counts: await countBothSides({ main, workspaces, from }, toMove),
    unfinishedSignUps: await from.$count(old.user, eq(old.user.emailVerified, false)),
  };
}

/** Reads a table that only this kind of database has, so one that is missing, not migrated or in another's place is refused. */
async function refuseUnlessReady({ main, regionDbs }: Pick<Deps, "main" | "regionDbs">) {
  const check = async (name: string, read: () => Promise<unknown>) => {
    try {
      await read();
    } catch (error) {
      throw new Error(`The ${name} database can't be used: ${reasonOf(error)}. Nothing was changed.`);
    }
  };
  await check("main", async () => main.select({ slug: workspaceList.slug }).from(workspaceList).limit(1));
  for (const { code, label } of REGIONS) {
    await check(`${label} region`, async () => (await regionDbs(code)).select().from(old.verifiedStaffEmail).limit(1));
  }
}

/** The workspaces with a verified login, oldest first. */
async function workspacesToMove(from: RegionDb): Promise<OldWorkspace[]> {
  const verified = from
    .select({ id: old.member.organizationId })
    .from(old.member)
    .innerJoin(old.user, eq(old.user.id, old.member.userId))
    .where(eq(old.user.emailVerified, true));
  return from.select().from(old.organization).where(inArray(old.organization.id, verified)).orderBy(asc(old.organization.createdAt), asc(old.organization.id));
}

/** Someone may have signed up with a present or old subdomain of theirs since the deployment, when the workspace list was empty. */
async function refuseTakenSubdomains({ main, from }: { main: MainDb; from: RegionDb }, workspaces: OldWorkspace[]) {
  const listed = await main.select({ id: workspaceList.id, slug: workspaceList.slug }).from(workspaceList);
  // One that is in the list from an earlier run has its subdomain there, perhaps a newer one.
  const toAdd = workspaces.filter(({ id }) => !listed.some((there) => there.id === id));
  const changes = await from.select().from(old.oldSubdomainChange).where(inArray(old.oldSubdomainChange.workspaceId, toAdd.map(({ id }) => id)));
  const theirs = new Set([...toAdd.map(({ slug }) => slug), ...changes.map(({ oldSubdomain }) => oldSubdomain)]);
  const moving = new Set(workspaces.map(({ id }) => id));
  const taken = listed.filter(({ id, slug }) => theirs.has(slug) && !moving.has(id));
  if (taken.length > 0) throw new Error(`Now the subdomain of another workspace: ${taken.map(({ slug }) => slug).join(", ")}. Nothing was changed.`);
}

async function moveWorkspace({ main, regionDbs, workspaces, from }: Deps & { from: RegionDb }, workspace: OldWorkspace) {
  const { id, slug, dataRegion, createdAt, name, timezone, teamSize, senderName, poweredByOnEmails } = workspace;
  if (name === null) throw new Error(`Workspace ${id} has no name.`);
  // With its old subdomains the first time only: later the daily cleanup lets go of them.
  await main.transaction(async (tx) => {
    const added = await tx.insert(workspaceList).values({ id, slug, dataRegion, createdAt }).onConflictDoNothing({ target: workspaceList.id }).returning({ id: workspaceList.id });
    if (added.length === 0) return;
    const changes = await from.select().from(old.oldSubdomainChange).where(eq(old.oldSubdomainChange.workspaceId, id)).orderBy(asc(old.oldSubdomainChange.id));
    if (changes.length > 0) await tx.insert(subdomainChange).values(changes.map(({ workspaceId, oldSubdomain, changedAt }) => ({ workspaceId, oldSubdomain, changedAt })));
  });
  // Makes its database if it has none, and brings it up to date. Does nothing for a workspace that was recorded before.
  await workspaces.provision(id, { name, timezone }, async (db) => {
    const staff = await staffOf(from, id);
    await db.transaction(async (tx) => {
      await tx.update(own.settings).set({ name, timezone, teamSize, senderName, poweredByOnEmails });
      await copyLogins(from, tx, id, staff.map((s) => s.id));
    });
    const emails = staff.map(({ email }) => ({ email, workspaceId: id }));
    await (await regionDbs(dataRegion)).insert(old.verifiedStaffEmail).values(emails).onConflictDoNothing();
  });
}

const staffOf = (from: RegionDb, workspaceId: string) =>
  from
    .select({ id: old.user.id, email: old.user.email })
    .from(old.user)
    .innerJoin(old.member, eq(old.member.userId, old.user.id))
    .where(and(eq(old.member.organizationId, workspaceId), eq(old.user.emailVerified, true)));

/** The logins with their role, password and sign-in history, under the same IDs. */
async function copyLogins(from: RegionDb, to: Pick<WorkspaceDb, "execute">, workspaceId: string, staffIds: string[]) {
  // As JSON text written and read by Postgres itself: JavaScript's dates would drop the microseconds.
  const copy = async (table: PgTable, rows: ReturnType<typeof sql>) => {
    const [{ json }] = ((await (from as Reader).execute(sql`select json_agg(t.it)::text as json from (${rows}) t`)) as unknown as { rows: { json: string | null }[] }).rows;
    if (json) await to.execute(sql`insert into ${table} overriding system value select * from json_populate_recordset(null::${table}, ${json}::json) on conflict do nothing`);
  };
  await copy(
    own.user,
    sql`select to_jsonb(u) || jsonb_build_object('role', m.role) as it from ${old.user} u join ${old.member} m on m.user_id = u.id
      where m.organization_id = ${workspaceId} and ${inArray(sql`u.id`, staffIds)}`,
  );
  await copy(own.account, sql`select to_jsonb(a) as it from ${old.account} a where ${inArray(sql`a.user_id`, staffIds)}`);
  await copy(own.signInEvent, sql`select to_jsonb(e) as it from ${old.signInEvent} e where ${inArray(sql`e.user_id`, staffIds)} order by e.id`);
  // The next sign-in is numbered after the moved ones.
  await to.execute(sql`select setval(pg_get_serial_sequence('sign_in_event', 'id'), coalesce(max(id), 1), max(id) is not null) from ${own.signInEvent}`);
}

/** Read back from where each thing now is. What people have added since doesn't count, so a second run gives the same. */
async function countBothSides({ main, workspaces, from }: Omit<Deps, "regionDbs"> & { from: RegionDb }, moved: OldWorkspace[]): Promise<Count[]> {
  const ids = moved.map(({ id }) => id);
  const events = await from
    .select({ id: old.signInEvent.id, userId: old.signInEvent.userId })
    .from(old.signInEvent)
    .innerJoin(old.user, eq(old.user.id, old.signInEvent.userId))
    .where(eq(old.user.emailVerified, true));
  const changes = await from.select().from(old.oldSubdomainChange).where(inArray(old.oldSubdomainChange.workspaceId, ids));
  const changeKey = (c: { workspaceId: string; oldSubdomain: string; changedAt: Date }) => `${c.workspaceId} ${c.oldSubdomain} ${c.changedAt.getTime()}`;
  const movedChanges = new Set((await main.select().from(subdomainChange).where(inArray(subdomainChange.workspaceId, ids))).map(changeKey));

  let logins = 0;
  let history = 0;
  for (const id of ids) {
    const db = await workspaces.open(id);
    const staffIds = (await staffOf(from, id)).map((s) => s.id);
    logins += await db.$count(own.user, inArray(own.user.id, staffIds));
    history += await db.$count(own.signInEvent, inArray(own.signInEvent.id, events.filter((e) => staffIds.includes(e.userId)).map((e) => e.id)));
  }
  return [
    { what: "Workspaces", old: ids.length, moved: await main.$count(workspaceList, and(inArray(workspaceList.id, ids), isNotNull(workspaceList.databaseName))) },
    { what: "Logins", old: await from.$count(old.user, eq(old.user.emailVerified, true)), moved: logins },
    { what: "Sign-in history rows", old: events.length, moved: history },
    { what: "Old subdomains", old: changes.length, moved: changes.filter((c) => movedChanges.has(changeKey(c))).length },
  ];
}
