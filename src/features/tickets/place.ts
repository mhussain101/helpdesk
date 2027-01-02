// Placing (#307, EML-04, baseline §1k): the one way a customer's message becomes a ticket, or a reply on one, however it
// arrived. Each way in does its own checks first, and decides whether the message is held instead: an email in
// src/features/receiving, a web form request in src/features/web-form, a reply or a new request from the portal in src/features/portal, files
// sent by an upload link in src/features/upload-links, a held message in src/features/held-messages. What is left to send afterwards is sendPlaced's (send-placed.ts).
import { eq } from "drizzle-orm";
import { customer, type LeftOut } from "@/db/workspace-schema";
import type { WorkspaceDb } from "@/db/workspaces";
import { customerFor, emailOf, fillName, rememberAddress } from "@/features/customers/customers";
import { recordReceipt, type CustomerEmail } from "@/features/customer-email/customer-email";
import { fileCount } from "@/features/files/file-rules";
import { recordFiles, type FileDeps, type KeptFile } from "@/features/files/files";
import { copyHeldFiles, recordLeftOut, storeFiles, type NewFile } from "@/features/files/incoming-files";
import type { TicketNews } from "@/features/staff-mail/staff-mail";
import type { Person } from "@/lib/mailer";
import { copyIn } from "./ccs";
import type { MadeTicket } from "./ticket-change";
import { addCustomerReply, answeredTicket, type Answering } from "./email-answers";
import { insertTicket } from "./new-ticket";

type Tx = Pick<WorkspaceDb, "select" | "insert" | "update" | "$count" | "execute">;

/** What a new ticket is made of. name: for a customer who is new. id: its own, when its files are in its folder already. */
export type TicketText = { name: string; subject: string; body: string; id?: string };

/** A customer's message, as its way in read it. Every address is in lower case. */
export type Message = WebFormMessage | EmailMessage | PortalMessage | UploadLinkMessage;

type WebFormMessage = { by: "web_form"; email: string } & TicketText;

export type EmailMessage = {
  by: "email";
  /** name: as the email gives it, for a customer who has none, or null. */
  from: { address: string; name: string | null };
  mailMessageId: string;
  /** Which of the workspace's addresses it is to (#203), if that was kept. */
  writtenTo: string | null;
  /** Who else it is to (#193). */
  copied: Person[];
  asTicket: TicketText;
  /** What it names as the ticket it answers (#149), or null when it names none. reply: its text there. asTicket: the ticket it makes instead when it can't join that one. */
  answers: { tickets: Answering; reply: string; asTicket: TicketText } | null;
};

/** What a signed-in customer sends from the portal: a reply on a request of theirs (#521), or a new request (#522). */
export type PortalMessage = {
  by: "portal";
  /** By ID, as staff may change their address while it is held. */
  customerId: string;
  /** The reference of the request it answers, or null for a new one. */
  answers: number | null;
  /** A new request's own; a reply has its request's, for the ticket it makes instead when it can't join that one. */
  subject: string;
  body: string;
  /** Who a new one copies in (#524): addresses that whyCustomerCannotAdd has checked. A reply copies in nobody. */
  copied: string[];
  /** Its files (#523), in the folder of the ticket it answers, or of the one with this ID that it makes, and checked there. None when it was held, as those are kept with it. */
  files?: KeptFile[];
  ticketId?: string;
};

/** Files that whoever had the ticket's upload link sent by it (#506), which is a message from its customer. It never makes a ticket. */
type UploadLinkMessage = {
  by: "upload_link";
  customerId: string;
  /** Locked by the caller, who has checked that it isn't deleted and is this customer's. */
  ticket: { id: string; number: number };
  /** In the ticket's own folder already, and checked there. */
  files: KeptFile[];
};

/** The workspace's file store, in storingFiles. arrived: the message's files, unless it was held, as those are kept with it. leftOut: those that weren't kept. */
export type MessageFiles = FileDeps & { arrived?: NewFile[]; leftOut?: LeftOut[] };

type How = {
  now: Date;
  /** It waited in the Held list, as the message with this ID. by: the staff member who let it through, or null for its sender's own link. receivedAt: an email shows it on its ticket (#427), and so does a message from the portal (#521, #522). */
  held?: { id: string; by: string | null; receivedAt: Date };
  /** Whether it shows that the address is really its sender's (#202): an email does, and so does an opened confirm link. */
  provesAddress: boolean;
};

/** What a message became. joined: a reply on that ticket, and not a new one. receipt, news: to send once it is saved (sendPlaced). */
export type Placed = {
  ticketId: string;
  number: number;
  messageId: string;
  joined: boolean;
  /** Or refused, as past the day's limit (#145) or to a suspended customer (#186). Null when none is due (getsReceipt). */
  receipt: CustomerEmail<"receipt"> | null;
  news: TicketNews;
};

/**
 * Makes the message a ticket, New, Normal and Unassigned, from the customer with its sender's address, or a new one; or, for an
 * email or a reply from the portal that answers a ticket of theirs, a reply there. A name it gives fills an empty saved one, but never replaces one.
 * Call it in a transaction that has what makes the message unique locked: an email's Message-ID, or the held message's row.
 */
export async function place(tx: Tx, files: MessageFiles, message: Message, { now, held, provesAddress }: How): Promise<Placed> {
  const letBy = held?.by ?? null;
  const from = await senderOf(tx, message);
  const { at, ...on } = await putOn(tx, from.address, message, letBy, now, held?.receivedAt);

  await fillName(tx, from.address, from.name);
  if (provesAddress) await rememberAddress(tx, from.address);
  if (message.by === "email") await copyIn(tx, on.ticketId, at, from.address, message.copied);
  // One at a time, so that each has a line of its own. One who can't be a CC any more, as the request was held, is left out as an email's is.
  if (message.by === "portal") for (const address of message.copied) await copyIn(tx, on.ticketId, at, from.address, [{ name: null, address }]);
  if (held) await copyHeldFiles(tx, files, held.id, on);
  else if (message.by === "upload_link" || message.by === "portal") await recordFiles(tx, on, message.files ?? []);
  else await storeFiles(tx, files, on, files.arrived ?? []);
  await recordLeftOut(tx, on.messageId, files.leftOut);

  const receipt = !on.joined && getsReceipt(message, held !== undefined) ? await recordReceipt(tx, on.ticketId, from.address, now) : null;
  const news: TicketNews = on.joined
    ? { kind: "customer_reply", ticketId: on.ticketId, messageId: on.messageId, by: letBy }
    : { kind: "new_ticket", ticketId: on.ticketId, by: letBy };
  return { ...on, receipt, news };
}

/** Whose message it is. name: fills an empty saved one. */
async function senderOf(tx: Tx, message: Message): Promise<EmailMessage["from"]> {
  switch (message.by) {
    case "email":
      return message.from;
    case "web_form":
      return { address: message.email, name: message.name };
    case "portal":
    case "upload_link": {
      const [{ email }] = await tx.select({ email: customer.email }).from(customer).where(eq(customer.id, message.customerId));
      return { address: emailOf(email), name: null };
    }
  }
}

/** A message that may answer a ticket. */
type Answer = Pick<EmailMessage, "asTicket" | "answers"> & { by: "email" | "portal"; mailMessageId: string | null; writtenTo: string | null };

function answering(message: EmailMessage | PortalMessage): Answer {
  if (message.by === "email") return message;
  const { by, answers, subject, body, ticketId: id } = message;
  const asTicket = { id, name: "", subject, body };
  return { by, asTicket, answers: answers === null ? null : { tickets: { mailMessageIds: [], numbers: [answers] }, reply: body, asTicket }, mailMessageId: null, writtenTo: null };
}

/**
 * Whether a message that became a new ticket gets a receipt; one that joined a ticket never does. An email that was held gets none, ever, as
 * answering spam or a machine is what holding it avoids (web-form-and-held.md). Nor does a held reply from the portal whose ticket was gone by then, as an email's. A suspended customer's is refused by recordReceipt itself (#186).
 */
function getsReceipt(message: Message, wasHeld: boolean): boolean {
  switch (message.by) {
    case "email":
      return !wasHeld;
    case "web_form":
      return true;
    case "portal":
      return message.answers === null;
    case "upload_link":
      return false;
  }
}

/** Where a message went. at: the change that added it, or made the ticket, for the lines of the CCs it copies in. */
type On = Pick<Placed, "ticketId" | "number" | "messageId" | "joined"> & { at: MadeTicket };

/** Each kind's own way to a ticket. */
function putOn(tx: Tx, address: string, message: Message, letBy: string | null, now: Date, cameAt?: Date): Promise<On> {
  switch (message.by) {
    case "web_form":
      return make(tx, message.by, address, message, letBy);
    case "upload_link":
      return joinWithFiles(tx, address, message);
    default:
      return joinOrMake(tx, address, answering(message), letBy, now, cameAt);
  }
}

/** Files sent by an upload link join its ticket, as the message "Sent 2 files". */
async function joinWithFiles(tx: Tx, address: string, { ticket: { id: ticketId, number }, files }: UploadLinkMessage): Promise<On> {
  const added = await addCustomerReply(tx, ticketId, { address, body: `Sent ${fileCount(files.length)}`, mailMessageId: null, writtenTo: null, byUploadLink: files.length });
  if (!added) throw new Error(`Ticket ${ticketId} takes no files from its customer.`);
  return { ticketId, number, ...added, joined: true };
}

/** An email or a message from the portal joins the ticket it answers, when it can, or else makes one, whose history says which ticket it answered, if any. */
async function joinOrMake(tx: Tx, address: string, message: Answer, letBy: string | null, now: Date, cameAt?: Date): Promise<On> {
  const { by, mailMessageId, writtenTo, asTicket, answers } = message;
  const came = { mailMessageId, writtenTo, cameAt };
  const answered = answers && (await answeredTicket(tx, address, answers.tickets, now));
  if (!answered) return make(tx, by, address, asTicket, letBy, came);
  const { id: ticketId, number } = answered;
  const added = answered.joins ? await addCustomerReply(tx, ticketId, { address, body: answers.reply, ...came }) : null;
  if (added) return { ticketId, number, ...added, joined: true };
  return make(tx, by, address, answers.asTicket, letBy, came, number);
}

/** Makes the ticket. letBy: the staff member who let the message through (#147), who gets the last history line. came: an email's, or a portal message's. inReplyTo: the number of the ticket it couldn't join (#149). */
async function make(
  tx: Tx,
  source: Exclude<Message["by"], "upload_link">,
  address: string,
  { id, name, subject, body }: TicketText,
  letBy: string | null,
  came: (Pick<Answer, "mailMessageId" | "writtenTo"> & { cameAt?: Date }) | null = null,
  inReplyTo: number | null = null,
): Promise<On> {
  const customerId = await customerFor(tx, address, name);
  const { id: ticketId, ...made } = await insertTicket(tx, { id, subject, priority: "normal", customerId, assigneeId: null, createdBy: null, source }, body, came);
  if (inReplyTo !== null) await made.at.line({ kind: "in_reply_to", number: inReplyTo, by: { customerId } });
  if (letBy) await made.at.line({ kind: "let_through", by: { staffId: letBy } });
  return { ticketId, ...made, joined: false };
}
