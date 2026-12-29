// The workspace list (#306): who has which subdomain. This module alone reads and writes the main database's two tables
// that say so, `workspace` and `subdomain_change`.
//
// A row of `workspace` is one of two things: a subdomain held by an unfinished sign-up, or a workspace. A hold becomes a
// workspace once its database is made (madeDatabase), so a hold is a row whose databaseName is empty. Only this file
// knows that: everyone else is given a workspace or a hold, and can't take one for the other.
//
// For 90 days after a workspace changes its subdomain (#152, baseline §1g, §1k), the one left behind takes everyone to
// the workspace's subdomain of the day, still receives its email, and is taken for everyone but that workspace. Counted
// from the change itself, whenever the daily job, which then deletes its row, runs.
//
// It names no person: which staff email or support address is in which workspace is in the region databases (ADR-0010).
//
// scripts/migrate.mts loads this file with plain Node, through ./workspaces.ts, so imports carry their .ts extension.
import { and, asc, desc, eq, gt, inArray, isNotNull, isNull, lte, ne } from "drizzle-orm";
import { isUniqueViolation } from "../lib/unique-violation.ts";
import type { MainDb } from "./client.ts";
import { subdomainChange, workspaceList } from "./main-schema.ts";

/** A workspace, at its subdomain of the day. region: its data region's code. databaseName: for ./workspaces.ts, which opens it. */
export type Workspace = { id: string; subdomain: string; region: string; databaseName: string };

/** A subdomain that an unfinished sign-up holds, under the ID its workspace will have. */
export type Held = { id: string; region: string };

/** A row of the list: a workspace, or a held subdomain. */
type Entry = { workspace: Workspace; held?: undefined } | { held: Held; workspace?: undefined };

/** What is at a subdomain. movedFrom: the subdomain asked for, when the workspace left it in the last 90 days. Null: nothing. */
export type At = (Extract<Entry, { workspace: Workspace }> & { movedFrom?: string }) | (Extract<Entry, { held: Held }> & { movedFrom?: undefined }) | null;

/** How often a workspace may change its subdomain. */
export type ChangeRule = { changes: number; withinMs: number };

export type Changed =
  | { ok: true; from: string }
  /** same: it has this subdomain already. taken: someone else has it, or left it in the last 90 days. */
  | { ok: false; why: "same" | "taken" }
  /** The rule's changes are used up until then. */
  | { ok: false; why: "too-many"; until: Date };

const OLD_SUBDOMAIN_MS = 90 * 24 * 60 * 60 * 1000;

const endedBy = (now: Date) => new Date(now.getTime() - OLD_SUBDOMAIN_MS);
const isKept = (subdomain: string, now: Date) => and(eq(subdomainChange.oldSubdomain, subdomain), gt(subdomainChange.changedAt, endedBy(now)));

const isWorkspace = isNotNull(workspaceList.databaseName);
const isHold = isNull(workspaceList.databaseName);

const row = { id: workspaceList.id, subdomain: workspaceList.slug, region: workspaceList.dataRegion, databaseName: workspaceList.databaseName };
type Row = Omit<Workspace, "databaseName"> & { databaseName: string | null };

/** For a row that is a workspace's. */
const asWorkspace = ({ databaseName, ...rest }: Row): Workspace => ({ ...rest, databaseName: databaseName! });

const asEntry = (found: Row): Entry => (found.databaseName === null ? { held: { id: found.id, region: found.region } } : { workspace: asWorkspace(found) });

/** What is at this subdomain: a workspace, one that has moved (see movedFrom), a held subdomain, or nothing. */
export async function at(main: MainDb, subdomain: string, now = new Date()): Promise<At> {
  const [here] = await main.select(row).from(workspaceList).where(eq(workspaceList.slug, subdomain));
  if (here) return asEntry(here);
  const [moved] = await main
    .select(row)
    .from(subdomainChange)
    .innerJoin(workspaceList, eq(workspaceList.id, subdomainChange.workspaceId))
    .where(and(isKept(subdomain, now), ne(workspaceList.slug, subdomain)))
    .limit(1);
  // Only a workspace changes its subdomain, never a hold.
  return moved ? { workspace: asWorkspace(moved), movedFrom: subdomain } : null;
}

/**
 * Whether a subdomain can be taken: nobody has it, holds it or left it in the last 90 days. for: the workspace that asks
 * for itself, whose own past and present subdomains are free to it. Only hold and changeSubdomain settle a race.
 */
export async function isFree(main: MainDb, subdomain: string, { for: workspaceId }: { for?: string } = {}, now = new Date()): Promise<boolean> {
  const [another, left] =
    workspaceId === undefined ? [undefined, undefined] : [ne(workspaceList.id, workspaceId), ne(subdomainChange.workspaceId, workspaceId)];
  // In this order: a change of subdomain at this moment moves it from the first to the second.
  return (
    (await main.$count(workspaceList, and(eq(workspaceList.slug, subdomain), another))) === 0 &&
    (await main.$count(subdomainChange, and(isKept(subdomain, now), left))) === 0
  );
}

/** What has this ID: a workspace, a held subdomain, or nothing. For ./workspaces.ts, which makes the one into the other. */
export async function entry(main: Pick<MainDb, "select">, id: string): Promise<Entry | null> {
  const [found] = await main.select(row).from(workspaceList).where(eq(workspaceList.id, id));
  return found ? asEntry(found) : null;
}

/** The workspace with this ID, or null: none, or only a held subdomain. */
export async function workspace(main: MainDb, id: string): Promise<Workspace | null> {
  return (await entry(main, id))?.workspace ?? null;
}

/** Every workspace, oldest first; or with ids, those of them that are one. */
export async function workspaces(main: MainDb, ids?: string[]): Promise<Workspace[]> {
  const found = await main
    .select(row)
    .from(workspaceList)
    .where(and(isWorkspace, ids && inArray(workspaceList.id, ids)))
    .orderBy(asc(workspaceList.createdAt));
  return found.map(asWorkspace);
}

/** Holds a subdomain for a sign-up. The unique constraint picks one winner of a race, whatever isFree told either. */
export async function hold(main: MainDb, { id, subdomain, region }: { id: string; subdomain: string; region: string }, now = new Date()): Promise<"held" | "taken"> {
  try {
    await main.insert(workspaceList).values({ id, slug: subdomain, dataRegion: region, createdAt: now });
    return "held";
  } catch (error) {
    if (isUniqueViolation(error)) return "taken";
    throw error;
  }
}

/** Lets go of the subdomains held under these IDs. Never touches a workspace. */
export async function letGo(main: MainDb, ids: string[]): Promise<void> {
  await main.delete(workspaceList).where(and(inArray(workspaceList.id, ids), isHold));
}

/** The IDs under which subdomains have been held in this data region since this moment or longer. */
export async function heldBefore(main: MainDb, region: string, before: Date): Promise<string[]> {
  const held = await main
    .select({ id: workspaceList.id })
    .from(workspaceList)
    .where(and(isHold, eq(workspaceList.dataRegion, region), lte(workspaceList.createdAt, before)));
  return held.map(({ id }) => id);
}

/** When the workspace can next change its subdomain, if the rule's changes are used up; null when it can now. */
export async function noChangeUntil(main: MainDb, id: string, { changes, withinMs }: ChangeRule, now = new Date()): Promise<Date | null> {
  const latest = await main
    .select({ at: subdomainChange.changedAt })
    .from(subdomainChange)
    .where(and(eq(subdomainChange.workspaceId, id), gt(subdomainChange.changedAt, new Date(now.getTime() - withinMs))))
    .orderBy(desc(subdomainChange.changedAt))
    .limit(changes);
  return latest.length < changes ? null : new Date(latest[changes - 1].at.getTime() + withinMs);
}

/** Moves the workspace to another subdomain at once, and remembers the one it left; or says why not, and changes nothing. */
export async function changeSubdomain(main: MainDb, id: string, to: string, now: Date, rule: ChangeRule): Promise<Changed> {
  try {
    return await main.transaction(async (tx): Promise<Changed> => {
      // Locked, so of two changes at once the second waits and is counted against the first.
      const [current] = await tx
        .select({ subdomain: workspaceList.slug })
        .from(workspaceList)
        .where(and(eq(workspaceList.id, id), isWorkspace))
        .for("update");
      if (!current) throw new Error(`No workspace ${id}.`);
      const until = await noChangeUntil(tx, id, rule, now);
      if (until) return { ok: false, why: "too-many", until };
      if (current.subdomain === to) return { ok: false, why: "same" };
      if (!(await isFree(tx, to, { for: id }, now))) return { ok: false, why: "taken" };
      await tx.update(workspaceList).set({ slug: to }).where(eq(workspaceList.id, id));
      await tx.insert(subdomainChange).values({ workspaceId: id, oldSubdomain: current.subdomain, changedAt: now });
      return { ok: true, from: current.subdomain };
    });
  } catch (error) {
    // Someone else took it at the same moment.
    if (isUniqueViolation(error)) return { ok: false, why: "taken" };
    throw error;
  }
}

/** The daily job: lets go of every subdomain left 90 days ago, and returns how many. */
export async function releaseOldSubdomains(main: MainDb, now = new Date()): Promise<number> {
  const released = await main.delete(subdomainChange).where(lte(subdomainChange.changedAt, endedBy(now))).returning({ id: subdomainChange.id });
  return released.length;
}

/** The hold under this ID becomes a workspace. Only ./workspaces.ts calls it, once the database is all there. */
export async function madeDatabase(tx: Pick<MainDb, "update">, id: string, databaseName: string): Promise<void> {
  await tx.update(workspaceList).set({ databaseName }).where(eq(workspaceList.id, id));
}
