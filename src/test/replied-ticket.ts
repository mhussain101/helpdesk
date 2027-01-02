// For tests: a ticket with a reply sent (#474, spec #471), on the clean workspaces of acme.ts and with what sends the emails from customer-emails.ts.
// Made by the app's own functions, and whatever they refuse throws here, so that no test checks it again.
import { eq } from "drizzle-orm";
import { outgoingEmail } from "@/db/workspace-schema";
import type { WorkspaceDb } from "@/db/workspaces";
import { send, type CustomerEmail, type Sender } from "@/features/customer-email/customer-email";
import { addCc } from "@/features/tickets/ccs";
import { createTicket } from "@/features/tickets/new-ticket";
import { workspaceStaff } from "@/features/tickets/staff";
import { addMessage } from "@/features/tickets/staff-changes";
import { main, PRIYA } from "./acme";

type TicketValues = {
  /** Who makes it. */
  staffId?: string;
  /** Who has it: whoever makes it, unless this says otherwise. "" is nobody. */
  assignee?: string;
  /** The customer's address. */
  email?: string;
};
type ReplyValues = {
  /** Who writes it. In the scene they make the ticket too. */
  staffId?: string;
  body?: string;
  /** The status it leaves. */
  status?: string;
  now?: Date;
};
type SceneValues = ReplyValues & Pick<TicketValues, "assignee"> & {
  /** The addresses copied in before the reply. */
  copiedIn?: string[];
};

/** The email's row, which send() takes too. */
type ReplyEmail = typeof outgoingEmail.$inferSelect & { kind: "reply" };
/** id: the ticket's. serviceId: the mail service's ID for the reply's email. */
type Replied = { id: string; email: ReplyEmail; serviceId: string };

/**
 * Tom Baker's ticket "Where is my parcel" in the workspace that `by` sends for, made by Priya, with her public reply "It's on its way." that
 * leaves it Pending, taken by the mail service. values: only what is different about it. unsent: the reply is saved, and its email not sent yet.
 */
export function repliedTicket(by: Sender, values?: SceneValues & { unsent?: false }): Promise<Replied>;
export function repliedTicket(by: Sender, values: SceneValues & { unsent: true }): Promise<Omit<Replied, "serviceId">>;
export async function repliedTicket(by: Sender, { assignee, copiedIn = [], unsent = false, ...reply }: SceneValues & { unsent?: boolean } = {}): Promise<Omit<Replied, "serviceId">> {
  const { staffId = PRIYA.id } = reply;
  const id = await tomsTicket(by.db, { staffId, assignee });
  for (const email of copiedIn) {
    const added = await addCc({ main, db: by.db, workspace: by.workspace }, { staffId }, id, email);
    if (!added.ok) throw new Error(`The CC was refused: ${JSON.stringify(added)}`);
  }
  if (!unsent) return { id, ...(await sendReply(by, id, reply)) };
  return { id, email: await rowOf(by.db, await saveReply(by.db, id, reply)) };
}

/** The ticket alone, for a test that does something before the reply. Its ID. */
export async function tomsTicket(db: WorkspaceDb, { staffId = PRIYA.id, assignee = staffId, email = "tom@example.com" }: TicketValues = {}): Promise<string> {
  const made = await createTicket(db, { staffId, staff: await workspaceStaff(db) }, { email, name: "Tom Baker", subject: "Where is my parcel", message: "It was due on Monday.", priority: "normal", assignee });
  if (!made.ok) throw new Error(`The ticket was refused: ${JSON.stringify(made)}`);
  return made.id;
}

/** A public reply on a ticket that is there, sent. */
export async function sendReply(by: Sender, id: string, values: ReplyValues = {}): Promise<Omit<Replied, "id">> {
  const saved = await saveReply(by.db, id, values);
  await send(by, saved);
  const email = await rowOf(by.db, saved);
  if (!email.serviceId) throw new Error("The mail service didn't take the reply");
  return { email, serviceId: email.serviceId };
}

/** The same, only saved: its email for send(), which says why when it is never to go, as to a suspended customer or past the day's limit. */
export async function saveReply(db: WorkspaceDb, id: string, { staffId = PRIYA.id, body = "It's on its way.", status = "pending", now }: ReplyValues = {}): Promise<CustomerEmail<"reply">> {
  const added = await addMessage(db, { staffId }, id, { kind: "reply", body, status }, { now });
  if (!added.ok || !added.email) throw new Error(`The reply was refused: ${JSON.stringify(added)}`);
  return added.email;
}

async function rowOf(db: WorkspaceDb, saved: CustomerEmail<"reply">): Promise<ReplyEmail> {
  if (saved.refused) throw new Error(`The reply isn't emailed: ${saved.refused}`);
  const [row] = await db.select().from(outgoingEmail).where(eq(outgoingEmail.id, saved.id));
  return { ...row, kind: "reply" };
}
