// A public reply's email (#142): only the new reply, then who it is from, then the files that go as links.
import { and, desc, eq, isNotNull, sql, type SQL } from "drizzle-orm";
import { customer, message, outgoingEmail, settings, ticket, user } from "@/db/workspace-schema";
import type { WorkspaceDb } from "@/db/workspaces";
import { fileSize, goAsLinks, LINKS_WORK_FOR } from "@/features/files/file-rules";
import { fileLinksEnd, filesToSend, readFiles, sharedFilePath } from "@/features/files/files";
import { deployment, workspaceOrigin } from "@/features/tenancy/site";
import { oneLine, type FileLinks } from "@/lib/email-body";
import type { Attachment, Mail } from "@/lib/mailer";
import { ccsOf } from "./ccs";
import { fromOf, mailFrom, workspaceIdOf, type Sender } from "./sender";
import { stillToSend } from "./states";

/**
 * The email of a reply that is still to be sent, as an answer to the latest email on the ticket, if there is one, and to the customer's own latest when
 * that one is a CC's (#193), which the customer may never have had: their next reply then names an email we know, even if the mail service gives ours another Message-ID (#149).
 * Null when there is nothing to send. A customer suspended since the reply was saved isn't sent it (#185), nor is anyone
 * else then; a CC suspended since is left off (#192). Its files go with it (#197): attached, or as links that work from now when they
 * are too big together.
 */
export async function writeReply(by: Sender, email: { id: string; attempt: number }, now: Date): Promise<(() => Promise<Mail>) | null> {
  const { db } = by;
  const [reply] = await db
    .select({
      to: outgoingEmail.to,
      cc: outgoingEmail.cc,
      mailMessageId: outgoingEmail.mailMessageId,
      messageId: message.id,
      body: message.body,
      addedBy: message.addedBy,
      number: ticket.number,
      subject: ticket.subject,
      ticketId: ticket.id,
      customerId: ticket.customerId,
      suspendedAt: customer.suspendedAt,
    })
    .from(outgoingEmail)
    .innerJoin(message, eq(outgoingEmail.messageId, message.id))
    .innerJoin(ticket, eq(outgoingEmail.ticketId, ticket.id))
    .innerJoin(customer, eq(ticket.customerId, customer.id))
    .where(stillToSend(email));
  if (!reply) return null;
  if (reply.suspendedAt) {
    await db.update(outgoingEmail).set({ state: "suspended", updatedAt: sql`clock_timestamp()` }).where(stillToSend(email));
    return null;
  }
  const suspended = (await ccsOf(db, reply.ticketId)).filter((copied) => copied.suspended).map((copied) => copied.email);
  const cc = reply.cc.filter((address) => !suspended.includes(address));
  if (cc.length < reply.cc.length) await db.update(outgoingEmail).set({ cc }).where(stillToSend(email));
  return async () => {
    const answers = [await latestEmail(db, reply.ticketId, eq(message.customerId, reply.customerId)), await latestEmail(db, reply.ticketId)];
    const [author] = await db.select({ firstName: user.firstName }).from(user).where(eq(user.id, reply.addedBy ?? ""));
    const from = await fromOf(by);
    const { attachments, links } = await replyFiles(by, reply.messageId, now);
    return mailFrom(from, {
      to: reply.to,
      cc,
      mailMessageId: reply.mailMessageId,
      answers,
      attachments,
      subject: `Re: ${oneLine(reply.subject)} [#${reply.number}]`,
      parts: [reply.body, [author?.firstName, from.name].filter(Boolean).join("\n"), ...(links ? [links] : [])],
    });
  };
}

/** The Message-ID of the latest email that came in on the ticket, or of the latest such one. */
async function latestEmail(db: WorkspaceDb, ticketId: string, such?: SQL): Promise<string | null> {
  const [latest] = await db
    .select({ mailMessageId: message.mailMessageId })
    .from(message)
    .where(and(eq(message.ticketId, ticketId), isNotNull(message.mailMessageId), such))
    .orderBy(desc(message.createdAt))
    .limit(1);
  return latest?.mailMessageId ?? null;
}

/** How a reply's files go with its email: attached, or as links with the last day they work. Nothing for one without files. */
async function replyFiles({ db, workspace: { slug, region }, store }: Sender, messageId: string, now: Date): Promise<{ attachments?: Attachment[]; links?: FileLinks }> {
  const files = await filesToSend(db, messageId);
  if (files.length === 0) return {};
  const workspace = { id: await workspaceIdOf(db), region };
  if (!goAsLinks(files)) return { attachments: await readFiles({ store, workspace }, files) };
  const until = fileLinksEnd(now);
  const [{ timezone }] = await db.select({ timezone: settings.timezone }).from(settings);
  const date = new Intl.DateTimeFormat("en-GB", { timeZone: timezone ?? "UTC", day: "numeric", month: "short", year: "numeric" }).format(until);
  const origin = workspaceOrigin(slug, deployment());
  return {
    links: { files: files.map(({ id, name, size }) => ({ name, size: fileSize(size), link: `${origin}${sharedFilePath(workspace, id, until)}` })), until: `${LINKS_WORK_FOR}, until ${date}.` },
  };
}
