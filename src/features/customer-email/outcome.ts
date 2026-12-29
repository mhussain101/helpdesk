// What became of an email the mail service took: it was delivered (#250), or couldn't be (#151): the address doesn't exist, the
// mailbox refuses it, or the mail service no longer sends to it because an earlier one bounced. Its workspace is the one whose
// address it came from.
import { and, desc, eq, inArray, isNotNull, sql } from "drizzle-orm";
import { outgoingEmail, ticket } from "@/db/workspace-schema";
import type { WorkspaceDb } from "@/db/workspaces";
import { countEmails } from "@/features/email-counts/email-counts";
import type { PublicWorkspace } from "@/features/workspaces/workspaces";
import type { DeliveredEmail, UndeliveredEmail } from "@/lib/mailer";
import { builtInAddress } from "./built-in-address";
import { workspaceSendingFrom, workspaceWithAddress, type FindingDeps, type FindingSenderDeps } from "./sender";
import { going } from "./states";

type Tx = Parameters<Parameters<WorkspaceDb["transaction"]>[0]>[0];
type Row = typeof outgoingEmail.$inferSelect;

/** What the caller does about the first news that an email bounced, in the transaction that records it, which has its ticket locked. */
export type WhenFirstBounced<T> = (tx: Tx, email: Pick<Row, "id" | "kind" | "ticketId">) => Promise<T>;

/**
 * Whose email the news was about, and the address it was for. bounced: "first" when the news is that it couldn't be delivered
 * and that wasn't known, "again" when it was; null for a delivery. step: what whenFirstBounced gave, or null when it didn't run.
 */
export type Outcome<T> = PublicWorkspace & { to: string; bounced: "first" | "again" | null; step: T | null };

/**
 * Records the mail service's news of an email: that it was delivered, or couldn't be, and for which addresses. Null, with nothing
 * changed, for an email that the workspace with its From address never sent. Throws when that can't be told yet, as an email is being
 * sent whose ID isn't saved: the mail service then tells us again.
 */
export async function recordOutcome<T = null>(deps: FindingSenderDeps, notice: UndeliveredEmail | DeliveredEmail, whenFirstBounced?: WhenFirstBounced<T>): Promise<Outcome<T> | null> {
  const found = await workspaceSendingFrom(deps, notice.from);
  if (!found) return null;
  const { db } = found;
  const [email] = await db.select().from(outgoingEmail).where(eq(outgoingEmail.serviceId, notice.serviceId));
  if (!email) {
    if ((await db.$count(outgoingEmail, going(new Date()))) > 0) throw new Error("News of an email came while one was being sent, which may be the one it is about.");
    return null;
  }
  const about = { ...found, to: email.to };
  if ("delivered" in notice) {
    await markDelivered(db, email.id, notice.delivered);
    return { ...about, bounced: null, step: null };
  }
  const { first, added, step } = await db.transaction(async (tx) => {
    // The ticket before its email, the order everything else locks them in.
    if (email.ticketId) await tx.select({ id: ticket.id }).from(ticket).where(eq(ticket.id, email.ticketId)).for("update");
    const marked = await markBounced(tx, email.id, notice.failed);
    return { ...marked, step: marked.first && whenFirstBounced ? await whenFirstBounced(tx, email) : null };
  });
  if (added > 0) await countEmails(db, "bounced", added);
  return { ...about, bounced: first ? "first" : "again", step };
}

/**
 * Records, in a transaction, that an email the mail service took couldn't be delivered (#151), and to which addresses
 * (#190): the one it was for, when the service names none. The service can tell of each address on its own, so one it names
 * later is still added. first: it wasn't known to have bounced. added: how many of the addresses are new.
 */
async function markBounced(tx: Tx, id: string, failed: string[]): Promise<{ first: boolean; added: number }> {
  const [email] = await tx.select().from(outgoingEmail).where(eq(outgoingEmail.id, id)).for("update");
  if (email?.state !== "sent" && email?.state !== "bounced") return { first: false, added: 0 };
  const all = [...new Set([...email.failed, ...(failed.length > 0 ? failed : [email.to])])];
  const added = all.length - email.failed.length;
  if (email.state === "bounced" && added === 0) return { first: false, added };
  await tx.update(outgoingEmail).set({ state: "bounced", failed: all, updatedAt: sql`clock_timestamp()` }).where(eq(outgoingEmail.id, id));
  return { first: email.state === "sent", added };
}

/** Records the addresses that an email the mail service took was delivered to (#250): the one it was for, when the service names none. */
async function markDelivered(db: WorkspaceDb, id: string, delivered: string[]): Promise<void> {
  await db.transaction(async (tx) => {
    const [email] = await tx.select().from(outgoingEmail).where(eq(outgoingEmail.id, id)).for("update");
    if (!email) return;
    const all = [...new Set([...email.delivered, ...(delivered.length > 0 ? delivered : [email.to])])];
    if (all.length > email.delivered.length) await tx.update(outgoingEmail).set({ delivered: all }).where(eq(outgoingEmail.id, id));
  });
}

/**
 * For the test page: the last reply emailed on ticket #number, in the workspace with this address, as the mail service's news names it:
 * from the address it was sent from (#313), which for one from before that was recorded is the workspace's built-in address. Null when there is none.
 */
export async function lastSentReply(deps: FindingDeps, address: string, number: number): Promise<{ serviceId: string; from: string; to: string; cc: string[] } | null> {
  const found = await workspaceWithAddress(deps, address);
  if (!found) return null;
  const [last] = await found.db
    .select({ serviceId: outgoingEmail.serviceId, sentFrom: outgoingEmail.sentFrom, to: outgoingEmail.to, cc: outgoingEmail.cc })
    .from(outgoingEmail)
    .innerJoin(ticket, eq(outgoingEmail.ticketId, ticket.id))
    .where(and(eq(ticket.number, number), eq(outgoingEmail.kind, "reply"), inArray(outgoingEmail.state, ["sent", "bounced"]), isNotNull(outgoingEmail.serviceId)))
    .orderBy(desc(outgoingEmail.createdAt))
    .limit(1);
  return last?.serviceId ? { serviceId: last.serviceId, from: last.sentFrom ?? builtInAddress(found.workspace), to: last.to, cc: last.cc } : null;
}
