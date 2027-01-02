// A customer's requests, as the portal shows them to that customer (#518, docs/requirements/later/portal.md). Every function takes who is
// signed in (requireCustomer, ./require-customer.ts) and answers only about requests that are theirs. What isn't theirs, was deleted or never was
// gets one answer, so nothing tells which. Each function exported here has its row in "the wall" in requests.test.ts, or is named there as about none.
//
// What a customer reads is chosen here, column by column, and never taken from the staff's read of a ticket (getTicket): something
// that staff get later doesn't show to customers unless it is added here too.
import { randomUUID } from "node:crypto";
import { and, asc, desc, eq, inArray, isNull, or, sql } from "drizzle-orm";
import { CCS_MAX, customer, heldMessage, message, ticket, ticketCc, ticketFile, user, type LeftOut } from "@/db/workspace-schema";
import type { WorkspaceDb } from "@/db/workspaces";
import { senderNameOf } from "@/features/customer-email/sender";
import type { SignedInCustomer } from "@/features/customer-logins/customer-logins";
import { customerName, emailInput, emailOf, isId } from "@/features/customers/customers";
import { notUploaded, sortChosen, STORAGE_FULL, typeRefused } from "@/features/files/file-rules";
import { attachFiles, checkUpload, fileLink, filesOn, inTicket, type Chosen, type FileDeps, type FileRefusal, type FilesToAttach, type KeptFile, type KeyOf, type ShownFile } from "@/features/files/files";
import { heldKey, recordHeldFiles } from "@/features/files/incoming-files";
import { keepUploads, openPass, publicFileName, startUploads, type PublicUploads, type WayIn } from "@/features/files/public-uploads";
import { hasRoomFor, startUploadThatFits, whatFits } from "@/features/files/storage";
import { heldAsSuspended } from "@/features/held-messages/held-messages";
import { hasWord, numberIn } from "@/features/search/search";
import { searchWords } from "@/features/search/search-text";
import { addCcAsCustomer, whyCustomerCannotAdd, type CustomersCcRefusal, type Helpdesk } from "@/features/tickets/ccs";
import type { TicketStatus } from "@/features/tickets/labels";
import { place, type Placed } from "@/features/tickets/place";
import { openForChange, solvedByItsCustomer, statusMovedAt } from "@/features/tickets/ticket-change";
import { messageInput, subjectInput } from "@/features/tickets/new-ticket";
import { NOT_CHECKED, NOT_TICKED, type BotCheck } from "@/features/web-form/bot-check";
import { settingsOf } from "@/features/workspaces/workspaces";
import { REQUEST_STATUS, type RequestStatus } from "./request-status";
import { AT_A_TIME, type RequestsView } from "./requests-view";

/** The signed-in customer, in the database of the workspace they are signed in at. */
export type PortalCustomer = { db: WorkspaceDb; customer: Pick<SignedInCustomer, "id"> };

/**
 * Whether a request is theirs, in a query of tickets: the only place that decides it. Being copied in doesn't count. Every read goes through
 * it, and so must everything a customer does to a request.
 */
const isTheirs = ({ customer: { id } }: PortalCustomer) => and(eq(ticket.customerId, id), isNull(ticket.deletedAt));

/** The messages a customer can see: never an internal note. Named one by one, so that a new kind isn't shown until it is added. */
const isPublic = inArray(message.kind, ["customer", "reply"]);

/** lastUpdate: of the newest thing they can see on it, a public message or a change of the status they are shown (decision 168). */
export type RequestRow = { number: number; subject: string; status: RequestStatus; lastUpdate: Date };

/** showMore: how many to ask for next, or null when these are all. */
export type MyRequests = { requests: RequestRow[]; showMore: number | null };

const TICKET_STATUSES = Object.keys(REQUEST_STATUS) as TicketStatus[];

/** The requests with this word in their subject or in a message the customer can see (#520). */
const withWord = (db: WorkspaceDb, word: string) =>
  or(
    hasWord(ticket.subject, word),
    inArray(
      ticket.id,
      db
        .select({ id: message.ticketId })
        .from(message)
        .where(and(isPublic, hasWord(message.body, word))),
    ),
  );

/**
 * Their requests, the last updated first: all of them, or those with the status asked for, or that a search finds by the staff search's rules for
 * words (tickets.md, "Search"). The one whose reference is searched for comes before the rest.
 */
export async function myRequests(reader: PortalCustomer, { q, status, show }: RequestsView): Promise<MyRequests> {
  const { db } = reader;
  const words = searchWords(q);
  // Only symbols: nothing has them. Without this, "every word" would be true of every request.
  if (q && !words.length) return { requests: [], showMore: null };
  const number = numberIn(q);
  const hasNumber = number === null ? undefined : eq(ticket.number, number);
  const searched = words.length ? or(hasNumber, and(...words.map((word) => withWord(db, word)))) : undefined;
  const shown = status ? inArray(ticket.status, TICKET_STATUSES.filter((one) => REQUEST_STATUS[one] === status)) : undefined;
  const newestMessage = sql`(select max(${message.createdAt}) from ${message} where ${message.ticketId} = ${ticket.id} and ${isPublic})`;
  const lastUpdate = sql`greatest(${newestMessage}, ${statusMovedAt(REQUEST_STATUS)})`.mapWith(ticket.updatedAt);
  const found = await db
    .select({ number: ticket.number, subject: ticket.subject, status: ticket.status, lastUpdate })
    .from(ticket)
    .where(and(isTheirs(reader), shown, searched))
    .orderBy(...(hasNumber ? [desc(hasNumber)] : []), desc(lastUpdate), desc(ticket.number))
    .limit(show + 1);
  return {
    requests: found.slice(0, show).map((row) => ({ ...row, status: REQUEST_STATUS[row.status] })),
    showMore: found.length > show ? show + AT_A_TIME : null,
  };
}

/**
 * by: the customer themselves, a staff member, or anyone else: a CC, now or before, or the customer it belonged to before, if they were kept as
 * a CC (else their messages became the new customer's: tickets.md, "Change customer"). name: what heads it. files: those on it, in order, each
 * opened by openFile. leftOut: those sent with it that weren't kept.
 */
export type RequestMessage = { id: string; by: "you" | "staff" | "cc"; name: string; body: string; at: Date; files: ShownFile[]; leftOut: LeftOut[] };

/**
 * solvedByYou: it is solved, and it was this customer who solved it last, not staff. copiedIn: its CCs' addresses, in the order they were added.
 * messages: the oldest first.
 */
export type OpenRequest = { number: number; subject: string; status: RequestStatus; solvedByYou: boolean; copiedIn: string[]; messages: RequestMessage[] };

/** The number that a reference in a page's address is, or null for what is no ticket's: a longer one is too big for the database to compare. */
const numberOf = (reference: string) => (/^[1-9]\d{0,8}$/.test(reference) ? Number(reference) : null);

/** One of their requests, by its reference as the page's address has it, or null: "We can't find that request". */
export async function openRequest(reader: PortalCustomer, reference: string): Promise<OpenRequest | null> {
  const number = numberOf(reference);
  if (number === null) return null;
  const { db } = reader;
  const [found] = await db
    .select({ id: ticket.id, number: ticket.number, subject: ticket.subject, status: ticket.status, solvedByCustomer: solvedByItsCustomer })
    .from(ticket)
    .where(and(eq(ticket.number, number), isTheirs(reader)));
  if (!found) return null;
  const { id, status: ticketStatus, solvedByCustomer, ...request } = found;
  const status = REQUEST_STATUS[ticketStatus];
  const [written, ccs, settings, files] = await Promise.all([
    db
      .select({
        id: message.id,
        kind: message.kind,
        body: message.body,
        at: message.createdAt,
        leftOut: message.leftOut,
        writer: { id: customer.id, name: customer.name, email: customer.email },
        agent: { firstName: user.firstName },
      })
      .from(message)
      .leftJoin(customer, eq(customer.id, message.customerId))
      .leftJoin(user, eq(user.id, message.addedBy))
      .where(and(eq(message.ticketId, id), isPublic))
      .orderBy(asc(message.createdAt), asc(message.id)),
    db
      .select({ email: customer.email })
      .from(ticketCc)
      .innerJoin(customer, eq(customer.id, ticketCc.customerId))
      .where(eq(ticketCc.ticketId, id))
      .orderBy(asc(ticketCc.seq)),
    settingsOf(db),
    filesOn(db, id),
  ]);
  const messages = written.map(({ kind, writer, agent, leftOut, ...shown }): RequestMessage => {
    // By its message, so a file on an internal note is never among them.
    const common = { ...shown, files: files.get(shown.id) ?? [], leftOut: leftOut ?? [] };
    // As their emails are signed: the first name alone, and only the business for someone who has left.
    if (kind === "reply" || !writer) return { ...common, by: "staff", name: [agent?.firstName, senderNameOf(settings)].filter(Boolean).join(" · ") };
    return writer.id === reader.customer.id ? { ...common, by: "you", name: "You" } : { ...common, by: "cc", name: customerName(writer) };
  });
  return { ...request, status, solvedByYou: status === "solved" && solvedByCustomer, copiedIn: ccs.map(({ email }) => email), messages };
}

/**
 * An address that opens this file for 5 minutes, or null when it isn't on a message they can see of a request that is theirs. However old it is:
 * the 30 days are only for the links in emails.
 */
export async function openFile(reader: PortalCustomer, files: FileDeps, id: string): Promise<string | null> {
  if (!isId(id)) return null;
  const [theirs] = await reader.db
    .select({ id: ticketFile.id })
    .from(ticketFile)
    .innerJoin(ticket, eq(ticket.id, ticketFile.ticketId))
    .innerJoin(message, eq(message.id, ticketFile.messageId))
    .where(and(eq(ticketFile.id, id), isTheirs(reader), isPublic));
  return theirs ? fileLink(reader.db, files, id) : null;
}

/** placed: what is left to send (sendPlaced), or null when the reply was held, which the customer is never told. error: what is wrong with the text, or null: "We can't find that request". fileErrors: why it can't go with its files. */
export type ReplyResult = { ok: true; placed: Placed | null } | { ok: false; error: string | null } | { ok: false; fileErrors: FileRefusal[] };

/** One of their requests as it is now, not locked. */
async function findTheirs(reader: PortalCustomer, reference: string): Promise<{ id: string; number: number } | null> {
  const number = numberOf(reference);
  if (number === null) return null;
  const [theirs] = await reader.db.select({ id: ticket.id }).from(ticket).where(and(eq(ticket.number, number), isTheirs(reader)));
  return theirs ? { id: theirs.id, number } : null;
}

/** error: why this file can't be attached, or null: "We can't find that request". */
type Unattached = { ok: false; error: string | null };

/**
 * A file is chosen for a reply on one of their requests (#523): where their browser may upload it, by the rules for a staff member's. before: the
 * bytes of those chosen before it.
 */
export async function startRequestUpload(
  reader: PortalCustomer,
  files: FileDeps,
  reference: string,
  asked: { name: string; size: number },
  before: number,
): Promise<Awaited<ReturnType<typeof startUploadThatFits>> | Unattached> {
  if (!(await findTheirs(reader, reference))) return { ok: false, error: null };
  return startUploadThatFits(reader.db, files, asked, before, "customer");
}

/** Whether what their browser uploaded for it can be attached. Its name and size are those to go on with. */
export async function checkRequestUpload(reader: PortalCustomer, files: FileDeps, reference: string, chosen: Chosen): Promise<Awaited<ReturnType<typeof checkUpload>> | Unattached> {
  if (!(await findTheirs(reader, reference))) return { ok: false, error: null };
  return checkUpload(files, chosen);
}

/** Whether what they send now is held (#186), which says what folder its files go in. Looked at again once they are locked, as staff may change it meanwhile. */
async function isHeldNow(reader: PortalCustomer): Promise<boolean> {
  const [sender] = await reader.db.select({ suspendedAt: customer.suspendedAt }).from(customer).where(eq(customer.id, reader.customer.id));
  return Boolean(sender?.suspendedAt);
}
const inHeld = (heldId: string): KeyOf => (files, id) => heldKey(files, heldId, id);

/** One of their requests, locked until the transaction ends: one that staff move to another customer or delete at the same moment isn't theirs. */
async function lockTheirs(tx: Pick<WorkspaceDb, "select">, reader: PortalCustomer, number: number) {
  const [theirs] = await tx
    .select({ id: ticket.id, subject: ticket.subject })
    .from(ticket)
    .where(and(eq(ticket.number, number), isTheirs(reader)))
    .for("update");
  return theirs;
}

/** A message's text as it was typed: a form sends each line break as two characters. */
const typed = (text: string) => text.replace(/\r\n?/g, "\n").trim();

/** Who is writing, locked until the transaction ends, before any ticket, as markAsSpam locks them: what is sent as they are suspended is placed already, or held. */
async function lockSender(tx: Pick<WorkspaceDb, "select">, reader: PortalCustomer) {
  const [sender] = await tx.select().from(customer).where(eq(customer.id, reader.customer.id)).for("no key update");
  return sender;
}

type HeldText = { id: string; subject: string; body: string } & ({ answersTicketId: string } | { portalRequest: true; copied: string[] });

/** Holds what a suspended customer sends (#186), with its files, which are in its folder already. */
async function hold(tx: Pick<WorkspaceDb, "insert">, sender: typeof customer.$inferSelect, held: HeldText, files: KeptFile[], now: Date) {
  await tx.insert(heldMessage).values({ senderName: sender.name ?? "", senderEmail: emailOf(sender.email), receivedAt: now, ...held, ...heldAsSuspended(sender.id, now) });
  await recordHeldFiles(tx, held.id, files);
}

const replyInput = messageInput("Enter a reply");

/** They were suspended, or no longer are, since its files were put where they belonged then. */
const CHANGED = { ok: false as const, changed: true as const };

/**
 * Their reply on one of their requests (#521), with the files uploaded for it (#523): it joins the ticket as an emailed reply does. A suspended
 * customer's is held instead (#186), and the ticket stays as it was. After a refusal nothing is saved, and its uploads are there for another try.
 */
export async function replyToRequest(reader: PortalCustomer, files: FilesToAttach, reference: string, text: string, now = new Date()): Promise<ReplyResult> {
  const reply = replyInput.safeParse(typed(text));
  if (!reply.success) return { ok: false, error: reply.error.issues[0].message };
  const theirs = await findTheirs(reader, reference);
  if (!theirs) return { ok: false, error: null };
  const held = await isHeldNow(reader);
  const heldId = randomUUID();
  const result = await attachFiles<ReplyResult | typeof CHANGED>(files, held ? inHeld(heldId) : inTicket(theirs.id), (kept) =>
    reader.db.transaction(async (tx) => {
      // They all come off, as a new request's do (decision 523.3).
      if ((await whatFits(tx, kept, now)).leftOut.length > 0) return { ok: false as const, fileErrors: files.chosen.map(({ uploadId }) => ({ uploadId, error: STORAGE_FULL.customer })) };
      const sender = await lockSender(tx, reader);
      const answered = await lockTheirs(tx, reader, theirs.number);
      if (!sender || !answered) return { ok: false as const, error: null };
      if (kept.length > 0 && Boolean(sender.suspendedAt) !== held) return CHANGED;
      const { id: answersTicketId, subject } = answered;
      if (sender.suspendedAt) {
        await hold(tx, sender, { id: heldId, subject, body: reply.data, answersTicketId }, kept, now);
        return { ok: true as const, placed: null };
      }
      const placed = await place(tx, files, { by: "portal", customerId: sender.id, answers: theirs.number, subject, body: reply.data, copied: [], files: kept }, { now, provesAddress: false });
      return { ok: true as const, placed };
    }),
  );
  return "changed" in result ? replyToRequest(reader, files, reference, text, now) : result;
}

/** cc: the addresses to copy in, as typed, with commas between them. */
export type NewRequestInput = { cc: string; subject: string; message: string };
/** files: a line for each thing wrong with them. */
export type NewRequestErrors = Partial<Record<keyof NewRequestInput | "botCheck", string>> & { files?: string[] };
/** By name and size: what the form has chosen. */
type ChosenFiles = { name: string; size: number }[];
/**
 * placed: as a reply's. takeOff: which files can't go, by their place among those chosen; the others can. checked: the bot check had passed by then,
 * so its box has to be ticked again. problem: a refusal that isn't about one field.
 */
export type NewRequestResult =
  | { ok: true; placed: Placed | null }
  | { ok: false; fieldErrors: NewRequestErrors; takeOff?: number[]; checked?: true }
  | { ok: false; problem: string };
/** Nothing is sent yet: the bot check has passed, and the files are to be uploaded for sendUploadedRequest (#523). */
export type FirstSendResult = NewRequestResult | { ok: false; uploads: PublicUploads };

/** What a customer is told of an address (in lower case) that they can't copy in. */
const CC_REFUSALS: Record<CustomersCcRefusal, (address: string) => string> = {
  own: () => "That's your own address",
  already: (address) => `${address} is already copied in`,
  full: () => `A request can have at most ${CCS_MAX} people copied in`,
  cannot: () => "That address can't be copied in",
};

/** The CC field of a new request: who it copies in, each once; or the first address that can't be, by name, as there may be several (decision 524.1). */
async function readCc(reader: PortalCustomer, helpdesk: Helpdesk, raw: string): Promise<{ ok: true; copied: string[] } | { ok: false; error: string }> {
  const copied = [...new Set(raw.split(",").map(emailOf).filter(Boolean))];
  if (copied.length > CCS_MAX) return { ok: false, error: CC_REFUSALS.full("") };
  for (const address of copied) {
    const email = emailInput.safeParse(address);
    if (!email.success) return { ok: false, error: `${email.error.issues[0].message}: ${address}` };
    const refusal = await whyCustomerCannotAdd(reader.db, helpdesk, { id: null, customerId: reader.customer.id }, address);
    if (refusal) return { ok: false, error: `${CC_REFUSALS[refusal](address)}: ${address}` };
  }
  return { ok: true, copied };
}

const newMessageInput = messageInput("Enter a message");

type NewRequest = { subject: string; body: string; copied: string[] };

/** The form's fields as they are kept, or what each bad one says. */
async function readRequest(reader: PortalCustomer, helpdesk: Helpdesk, raw: NewRequestInput): Promise<{ ok: true; request: NewRequest } | { ok: false; fieldErrors: NewRequestErrors }> {
  const subject = subjectInput.safeParse(raw.subject.trim());
  const body = newMessageInput.safeParse(typed(raw.message));
  const cc = await readCc(reader, helpdesk, raw.cc);
  if (cc.ok && subject.success && body.success) return { ok: true, request: { subject: subject.data, body: body.data, copied: cc.copied } };
  const fieldErrors: NewRequestErrors = {};
  if (!cc.ok) fieldErrors.cc = cc.error;
  if (!subject.success) fieldErrors.subject = subject.error.issues[0].message;
  if (!body.success) fieldErrors.message = body.error.issues[0].message;
  return { ok: false, fieldErrors };
}

/** A new request's files (#523). Each pass is good for one request of one customer, whose IDs it has, for as long as the web form's. */
const REQUEST_UPLOADS: WayIn = { signedAs: "portal request uploads", minutes: 30, errorsOf: (files) => sortChosen(files).errors, typeRefused, notUploaded: (names) => names.map(notUploaded) };
const goodFor = (reader: PortalCustomer, requestId: string) => `${reader.customer.id}/${requestId}`;

const everyOne = (files: ChosenFiles) => files.map((_, i) => i);
/** None fits, as far as they are told: they all come off, so that the request can go without them. */
const noRoomFor = (files: ChosenFiles) => ({ ok: false as const, fieldErrors: { files: [STORAGE_FULL.customer] }, takeOff: everyOne(files) });
const notUploadedAny = (files: ChosenFiles) => ({ ok: false as const, fieldErrors: { files: files.map(({ name }) => notUploaded(publicFileName(name))) }, checked: true as const });

type NewRequestDeps = Helpdesk & { files: FileDeps };

/**
 * Their new request (#522): a New ticket that nobody has yet, with no email to confirm, as their login has proved their address. Every bad field
 * gets its message, and then, or without a passed bot check, nothing is saved. A suspended customer's is held instead (#186). One with files isn't
 * sent yet: its answer says where they may be uploaded (#523).
 * botCheck: the web form's; raw.botCheck is the token of its box. ip: the customer's, or null if unknown.
 */
export async function sendNewRequest(
  reader: PortalCustomer,
  { files, botCheck, ip, ...helpdesk }: NewRequestDeps & { botCheck: BotCheck; ip: string | null },
  raw: NewRequestInput & { botCheck: string; files?: ChosenFiles },
  now = new Date(),
): Promise<FirstSendResult> {
  const read = await readRequest(reader, helpdesk, raw);
  const chosen = (raw.files ?? []).map(({ name, size }) => ({ name: publicFileName(name), size }));
  const wrongFiles = sortChosen(chosen).errors;
  if (!read.ok || wrongFiles.length > 0 || !raw.botCheck) {
    const fieldErrors: NewRequestErrors = read.ok ? {} : read.fieldErrors;
    if (wrongFiles.length > 0) fieldErrors.files = wrongFiles;
    if (!raw.botCheck) fieldErrors.botCheck = NOT_TICKED;
    return { ok: false, fieldErrors };
  }
  // Before the bot check, whose box would have to be ticked again.
  if (chosen.length > 0 && !(await hasRoomFor(reader.db, chosen.reduce((total, { size }) => total + size, 0), now))) return noRoomFor(chosen);

  const checked = await botCheck(raw.botCheck, ip);
  if (checked === "refused") return { ok: false, fieldErrors: { botCheck: NOT_TICKED } };
  if (checked === "unreachable") return { ok: false, problem: NOT_CHECKED };

  if (chosen.length > 0) {
    try {
      return { ok: false, uploads: await startUploads(files, REQUEST_UPLOADS, goodFor(reader, randomUUID()), chosen, now) };
    } catch (error) {
      console.error("The file store failed:", files.workspace.id, String(error));
      return notUploadedAny(chosen);
    }
  }
  return reader.db.transaction(async (tx) => placeOrHold(tx, files, await lockSender(tx, reader), read.request, { id: randomUUID(), kept: [] }, now));
}

/** Makes the request a ticket, or holds it for a suspended customer. id: of either one, whose folder its files are in. sender: locked. */
async function placeOrHold(
  tx: Parameters<typeof place>[0],
  files: FileDeps,
  sender: typeof customer.$inferSelect,
  request: NewRequest,
  { id, kept }: { id: string; kept: KeptFile[] },
  now: Date,
): Promise<{ ok: true; placed: Placed | null }> {
  if (sender.suspendedAt) {
    await hold(tx, sender, { id, ...request, portalRequest: true }, kept, now);
    return { ok: true, placed: null };
  }
  const placed = await place(tx, files, { by: "portal", customerId: sender.id, answers: null, ...request, files: kept, ticketId: id }, { now, provesAddress: false });
  return { ok: true, placed };
}

/** A pass was used again once its request was sent: it is answered as sent, and nothing more is. */
const SENT_ALREADY = { ok: true as const, placed: null };
const isSent = async (db: Pick<WorkspaceDb, "$count">, id: string) => (await db.$count(ticket, eq(ticket.id, id))) + (await db.$count(heldMessage, eq(heldMessage.id, id))) > 0;

/**
 * The second send of a new request with files, once they are uploaded (#523): checks what was really stored, then sends the request with them as
 * sendNewRequest does one without. pass: from the first send, whose bot check it stands for. All or nothing: after a refusal nothing is kept.
 */
export async function sendUploadedRequest(
  reader: PortalCustomer,
  { files, ...helpdesk }: NewRequestDeps,
  raw: NewRequestInput & { pass: string; files: ChosenFiles },
  now = new Date(),
): Promise<NewRequestResult> {
  const read = await readRequest(reader, helpdesk, raw);
  if (!read.ok) return { ...read, checked: true };
  const pass = openPass(files, REQUEST_UPLOADS, raw.pass, now);
  const id = pass?.goodFor.split("/")[1] ?? "";
  if (!pass || pass.goodFor !== goodFor(reader, id)) return notUploadedAny(raw.files);
  if (await isSent(reader.db, id)) return SENT_ALREADY;

  const held = await isHeldNow(reader);
  const keyOf = held ? inHeld(id) : inTicket(id);
  let result: NewRequestResult = SENT_ALREADY;
  // Copied and checked before anything is locked, as staff's are: 50 MB files and HEIC pictures take a while.
  const stored = await keepUploads(files, REQUEST_UPLOADS, pass, (file) => keyOf(files, file), async (kept) => {
    result = await reader.db.transaction(async (tx): Promise<NewRequestResult> => {
      const { leftOut } = await whatFits(tx, kept, now);
      const sender = await lockSender(tx, reader);
      if (await isSent(tx, id)) return SENT_ALREADY;
      if (leftOut.length > 0) return { ...noRoomFor(raw.files), checked: true };
      // Suspended, or no longer, since: they are in the wrong folder.
      if (Boolean(sender.suspendedAt) !== held) return notUploadedAny(raw.files);
      return placeOrHold(tx, files, sender, read.request, { id, kept }, now);
    });
    return result.ok && result !== SENT_ALREADY ? kept : null;
  });
  if (stored.ok) return result;
  // The same press arrived twice, and the other one sent the request and cleared its uploads meanwhile.
  if (await isSent(reader.db, id)) return SENT_ALREADY;
  const { errors, refused } = stored;
  return { ok: false, fieldErrors: { files: errors }, ...(refused.length > 0 && { takeOff: refused }), checked: true };
}

/**
 * "Mark as solved" on one of their requests (#525): the ticket is Solved, with its own history line, and nobody is emailed. One that is solved
 * already, as they are shown it, stays as it is. A suspended customer's is real too (decision 163). False: "We can't find that request".
 */
export async function markAsSolved(reader: PortalCustomer, reference: string): Promise<boolean> {
  const number = numberOf(reference);
  if (number === null) return false;
  return reader.db.transaction(async (tx) => {
    const theirs = await lockTheirs(tx, reader, number);
    const open = theirs ? await openForChange(tx, theirs.id) : "missing";
    if (open === "missing" || open === "deleted") return false;
    const { status } = open.ticket;
    if (REQUEST_STATUS[status] === "solved") return true;
    const at = await open.change({ status: "solved" });
    await at.line({ kind: "solved_by_customer", from: status, by: { customerId: reader.customer.id } });
    return true;
  });
}

/** error: what is wrong with the address, or null: "We can't find that request". */
export type CopyInResult = { ok: true } | { ok: false; error: string | null };

/**
 * "Add someone" on one of their requests (#524): the address is a CC of the ticket at once, with the history line that an email which copies them in
 * writes, and nobody is emailed. A suspended customer's is real too (decision 163).
 */
export async function copySomeoneIn(reader: PortalCustomer, helpdesk: Helpdesk, reference: string, rawEmail: string): Promise<CopyInResult> {
  const address = emailOf(rawEmail);
  if (!address) return { ok: false, error: "Enter an email address" };
  const email = emailInput.safeParse(address);
  if (!email.success) return { ok: false, error: email.error.issues[0].message };
  const number = numberOf(reference);
  if (number === null) return { ok: false, error: null };
  return reader.db.transaction(async (tx) => {
    const theirs = await lockTheirs(tx, reader, number);
    const open = theirs ? await openForChange(tx, theirs.id) : "missing";
    if (open === "missing" || open === "deleted") return { ok: false as const, error: null };
    const refusal = await addCcAsCustomer(tx, helpdesk, open, address);
    return refusal ? { ok: false as const, error: CC_REFUSALS[refusal](address) } : { ok: true as const };
  });
}
