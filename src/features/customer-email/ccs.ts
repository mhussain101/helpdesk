// The CCs a reply is emailed to (#192), for the files of this folder alone. The screen's own list is ticketCcs in
// src/features/tickets/ccs.ts, which can't be used here: tickets import this folder.
import { asc, eq, sql } from "drizzle-orm";
import { customer, ticketCc } from "@/db/workspace-schema";
import type { WorkspaceDb } from "@/db/workspaces";

/** The addresses of a ticket's CCs, in the order they were added. suspended: they are now, so they are emailed nothing. */
export const ccsOf = (db: Pick<WorkspaceDb, "select">, ticketId: string): Promise<{ email: string; suspended: boolean }[]> =>
  db
    .select({ email: customer.email, suspended: sql<boolean>`${customer.suspendedAt} is not null` })
    .from(ticketCc)
    .innerJoin(customer, eq(ticketCc.customerId, customer.id))
    .where(eq(ticketCc.ticketId, ticketId))
    .orderBy(asc(ticketCc.seq));

/** Those a reply goes to now. */
export const ccAddresses = async (db: Pick<WorkspaceDb, "select">, ticketId: string): Promise<string[]> =>
  (await ccsOf(db, ticketId)).filter(({ suspended }) => !suspended).map(({ email }) => email);
