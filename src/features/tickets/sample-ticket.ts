// The sample ticket (#90, baseline §1e): making it as the owner finishes onboarding, which ticket it is, and what a sample can't have.
// What its sheet shows is in sample-to-reply.ts. The CCs ask this file what a sample is, and the open ticket shows the CCs, so it imports neither.
import { message, ticket, ticketCounter } from "@/db/workspace-schema";
import type { WorkspaceDb } from "@/db/workspaces";
import { customerFor } from "@/features/customers/customers";
import { isSampleCustomer, SAMPLE_CUSTOMER_EMAIL } from "@/features/customers/sample-customer";
import { justMade } from "./ticket-change";

/** The sample ticket (#90, baseline §1e), word for word. Its message: owner, 23 Dec 2026. */
const SAMPLE = {
  email: SAMPLE_CUSTOMER_EMAIL,
  name: "Sample customer",
  subject: "SAMPLE: Unable to sign in after a password reset",
  message: [
    "Hi, this is a sample message so you can try replying.",
    "I reset my password this morning, but the new one doesn't work: the sign-in page says my email or password is wrong. I've tried three times.",
    "Can you help me get back into my account?",
    "Thanks",
  ].join("\n\n"),
};

/**
 * Makes the sample ticket when the owner finishes onboarding (#90): a real ticket, #1, from "Sample customer", New,
 * Normal and assigned to the owner. ChatNow made it, so its message's "Added by" and its "created" line have no staff
 * member. At most once per workspace, and only as its first ticket: the ticket counter is its record, and that row
 * outlives the ticket, so a second call, two at once, or one after the sample is deleted makes nothing and gives null.
 */
export async function makeSampleTicket(db: WorkspaceDb, by: { ownerId: string }): Promise<{ id: string } | null> {
  return db.transaction(async (tx) => {
    const [first] = await tx.insert(ticketCounter).values({ lastNumber: 1 }).onConflictDoNothing().returning({ number: ticketCounter.lastNumber });
    if (!first) return null;
    const customerId = await customerFor(tx, SAMPLE.email, SAMPLE.name);
    const [made] = await tx
      .insert(ticket)
      .values({ number: first.number, subject: SAMPLE.subject, customerId, assigneeId: by.ownerId, createdBy: null })
      .returning({ id: ticket.id, createdAt: ticket.createdAt });
    await tx.insert(message).values({ ticketId: made.id, customerId, addedBy: null, body: SAMPLE.message, createdAt: made.createdAt });
    await justMade(tx, made.id).line({ kind: "created", by: null });
    return { id: made.id };
  });
}

/**
 * On the owner finishing onboarding (#90): makes the sample ticket in their workspace's database (`open`) and gives
 * its ID, for the inbox to open "Reply to a sample ticket" over. Null when there is none to show: it was made before,
 * or it can't be made. A failure is logged, never thrown, so the owner always reaches their inbox.
 */
export async function sampleTicketAfterOnboarding(open: () => Promise<WorkspaceDb>, ownerId: string): Promise<string | null> {
  try {
    return (await makeSampleTicket(await open(), { ownerId }))?.id ?? null;
  } catch (error) {
    console.error("Sample ticket not made after onboarding; the inbox opens without it:", ownerId, String(error));
    return null;
  }
}

/** Whether this is the sample ticket (#90): the one ChatNow itself made. */
export const isSampleTicket = ({ source, createdBy }: Pick<typeof ticket.$inferSelect, "source" | "createdBy">) => source === "staff" && createdBy === null;

/** Whether a ticket of this customer is only for trying things out: the sample ticket, whoever it was moved to, or one of the sample customer's. */
const isSample = (open: Pick<typeof ticket.$inferSelect, "source" | "createdBy">, sender: { email: string }) => isSampleTicket(open) || isSampleCustomer(sender.email);

/** Whether a ticket of this customer can be marked as spam (#187): not a sample, whose customer can't be suspended. */
export const canBeSpam = (open: Pick<typeof ticket.$inferSelect, "source" | "createdBy">, sender: { email: string }) => !isSample(open, sender);

/** Whether people can be copied on a ticket of this customer (#192): not on a sample. */
export const canHaveCcs = (open: Pick<typeof ticket.$inferSelect, "source" | "createdBy">, sender: { email: string }) => !isSample(open, sender);
