// Each workspace's emails, counted day by day in its own database (#287, EML-01, EML-03; docs/requirements/email.md,
// "Counting each workspace's emails"). Whatever hands an email to the mail service, takes one in or hears of a bounce says so
// here, once that is done. Emails sent before a workspace exists, and "Forgot your subdomain?", are in no workspace's count.
// A month's totals, for the operator, have the size of each workspace's files beside them (#292).
//
// scripts/email-totals.mts loads this file with plain Node, so what it imports as it runs carries its .ts extension.
import { and, gte, lt, sql } from "drizzle-orm";
import { emailCount, SENT_EMAILS, type COUNTED_EMAILS } from "../../db/workspace-schema.ts";
import type { DatabaseServer, WorkspaceDb, WorkspaceDirectory } from "../../db/workspaces.ts";
import { storageUsed } from "../files/storage-used.ts";

export type CountedEmail = (typeof COUNTED_EMAILS)[number];

const dayOf = (date: Date) => date.toISOString().slice(0, 10);

/**
 * Adds to the day's total. Never throws: a count that fails is logged, and what it counted carries on. So never call it in a
 * transaction, which a failure would undo. emails: one for each address, as in the daily limit.
 */
export async function countEmails(db: Pick<WorkspaceDb, "insert">, kind: CountedEmail, emails: number, now = new Date()): Promise<void> {
  try {
    await db
      .insert(emailCount)
      .values({ day: dayOf(now), kind, emails })
      .onConflictDoUpdate({ target: [emailCount.day, emailCount.kind], set: { emails: sql`${emailCount.emails} + excluded.emails` } });
  } catch (error) {
    console.error(`Emails not counted (${kind}, ${emails}):`, String(error));
  }
}

/**
 * One workspace's month. kinds: each kind of email that has any; sent: all of them but what came in and what bounced. fileBytes: the size
 * of its files now, whichever the month (#292). error: why its database couldn't be read.
 */
export type MonthlyTotals = { workspaceId: string; region: string } & (
  | { sent: number; received: number; bounced: number; kinds: Partial<Record<CountedEmail, number>>; fileBytes: number }
  | { error: string }
);

/** Every workspace's totals for a month in UTC, "2026-12", oldest workspace first. Only reads: it migrates no database, unlike opening a workspace. */
export async function monthlyTotals(
  { workspaces, servers }: { workspaces: Pick<WorkspaceDirectory, "all">; servers: Record<string, Pick<DatabaseServer, "open">> },
  month: string,
): Promise<MonthlyTotals[]> {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw new Error(`Not a month: "${month}". Write it as 2026-12.`);
  const [year, monthNumber] = month.split("-").map(Number);
  const inMonth = and(gte(emailCount.day, `${month}-01`), lt(emailCount.day, dayOf(new Date(Date.UTC(year, monthNumber, 1)))));

  const totals: MonthlyTotals[] = [];
  for (const { workspaceId, region, databaseName } of await workspaces.all()) {
    try {
      const db = await servers[region].open(databaseName);
      const rows = await db
        .select({ kind: emailCount.kind, emails: sql<number>`sum(${emailCount.emails})::int` })
        .from(emailCount)
        .where(inMonth)
        .groupBy(emailCount.kind);
      const kinds: Partial<Record<CountedEmail, number>> = Object.fromEntries(rows.map(({ kind, emails }) => [kind, emails]));
      const sent = SENT_EMAILS.reduce((sum, kind) => sum + (kinds[kind] ?? 0), 0);
      totals.push({ workspaceId, region, sent, received: kinds.received ?? 0, bounced: kinds.bounced ?? 0, kinds, fileBytes: await storageUsed(db) });
    } catch (error) {
      const { message, cause } = error as Error;
      totals.push({ workspaceId, region, error: cause instanceof Error ? cause.message : message });
    }
  }
  return totals;
}
