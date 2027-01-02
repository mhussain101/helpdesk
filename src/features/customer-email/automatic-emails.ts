// The emails whose words are ours: a ticket's receipt, a web form request's confirm email (#144), "Ask for details" (#202), and those
// about a customer's login (#479). Each is marked as one that goes by itself, also "Ask for details", which a staff member asks for: no machine should answer it.
import { and, asc, eq, isNotNull } from "drizzle-orm";
import { heldMessage, message, outgoingEmail, ticket } from "@/db/workspace-schema";
import { oneLine } from "@/lib/email-body";
import { fromOf, mailFrom, type Sender, type Written } from "./sender";
import { stillToSend, type ToSend } from "./states";

/**
 * The receipt of a ticket the customer sent themselves (#144): its reference, and that they can reply to it. That
 * of an email's ticket (#148) is an answer to the email, and shows under it in their email app.
 */
export async function writeReceipt(by: Sender, email: ToSend): Written {
  const [about] = await by.db
    .select({
      to: outgoingEmail.to,
      mailMessageId: outgoingEmail.mailMessageId,
      number: ticket.number,
      subject: ticket.subject,
      source: ticket.source,
      answers: message.mailMessageId,
    })
    .from(outgoingEmail)
    .innerJoin(ticket, eq(outgoingEmail.ticketId, ticket.id))
    .leftJoin(message, and(eq(message.ticketId, ticket.id), isNotNull(message.mailMessageId)))
    .where(stillToSend(email))
    .orderBy(asc(message.createdAt))
    .limit(1);
  if (!about) return null;
  return async () => {
    const from = await fromOf(by);
    return mailFrom(from, {
      to: about.to,
      mailMessageId: about.mailMessageId,
      answers: [about.answers],
      automatic: "auto-replied",
      subject: `${about.source === "email" ? "Re: " : ""}${oneLine(about.subject)} [#${about.number}]`,
      parts: ["We've got your request and we'll reply by email.", `Your reference is #${about.number}. To add anything, reply to this email.`, from.name],
    });
  };
}

/** The email that confirms a held web form request (#144). link: the one that sends the request. */
export async function writeConfirm(by: Sender, email: ToSend, { link }: { link: string }): Written {
  const [about] = await by.db
    .select({ to: outgoingEmail.to, mailMessageId: outgoingEmail.mailMessageId, subject: heldMessage.subject })
    .from(outgoingEmail)
    .innerJoin(heldMessage, eq(outgoingEmail.heldMessageId, heldMessage.id))
    .where(stillToSend(email));
  if (!about) return null;
  return async () => {
    const from = await fromOf(by);
    return mailFrom(from, {
      to: about.to,
      mailMessageId: about.mailMessageId,
      automatic: "auto-generated",
      subject: `Confirm your request to ${from.name}`,
      parts: [
        `You wrote to ${from.name} about "${oneLine(about.subject)}". Confirm your email address to send your request:`,
        { button: "Send my request", link },
        "The link works for 7 days, once. If this wasn't you, ignore this email and nothing is sent.",
      ],
    });
  };
}

/** The email that asks a customer for their details (#202). link: the form's. asksName: for their name too. */
export async function writeDetails(by: Sender, email: ToSend, { link, asksName }: { link: string; asksName: boolean }): Written {
  const [about] = await by.db.select({ to: outgoingEmail.to, mailMessageId: outgoingEmail.mailMessageId }).from(outgoingEmail).where(stillToSend(email));
  if (!about) return null;
  return async () => {
    const from = await fromOf(by);
    return mailFrom(from, {
      ...about,
      automatic: "auto-generated",
      subject: `${from.name} would like your ${asksName ? "details" : "phone number"}`,
      parts: [
        asksName
          ? `So that ${from.name} knows who you are and can reach you if an email doesn't, please add your name and phone number:`
          : `So that ${from.name} can reach you if an email doesn't, please add your phone number:`,
        { button: "Add my details", link },
        "The link works for 7 days. If you'd rather not, ignore this email.",
      ],
    });
  };
}

/** The email that confirms the address of a customer's sign-up (#479). link: the one that makes their login. */
export async function writeLoginConfirm(by: Sender, email: ToSend, { link }: { link: string }): Written {
  const [about] = await by.db.select({ to: outgoingEmail.to, mailMessageId: outgoingEmail.mailMessageId }).from(outgoingEmail).where(stillToSend(email));
  if (!about) return null;
  return async () => {
    const from = await fromOf(by);
    return mailFrom(from, {
      ...about,
      automatic: "auto-generated",
      subject: `Confirm your email address for ${from.name}`,
      parts: [
        `You asked for a login to see your requests to ${from.name} and reply to them. Before we open it, we need to know that this email address is yours.`,
        { button: "Confirm my email address", link },
        "The link works for 24 hours. If you didn't ask for a login, you can ignore this email: nothing will be opened in your name.",
      ],
    });
  };
}

/** The email with which a customer chooses a new password (#483). link: the page where they do. */
export async function writeLoginReset(by: Sender, email: ToSend, { link }: { link: string }): Written {
  const [about] = await by.db.select({ to: outgoingEmail.to, mailMessageId: outgoingEmail.mailMessageId }).from(outgoingEmail).where(stillToSend(email));
  if (!about) return null;
  return async () => {
    const from = await fromOf(by);
    return mailFrom(from, {
      ...about,
      automatic: "auto-generated",
      subject: `Choose a new password for ${from.name}`,
      parts: [
        `You asked to choose a new password for your login to ${from.name}.`,
        { button: "Choose a new password", link },
        "The link works for 60 minutes, once. If you didn't ask, you can ignore this email: your password stays as it is.",
      ],
    });
  };
}

/** The email that tells a customer their login was locked (#485). link: the page that sends a link to choose a new password. */
export async function writeLoginLocked(by: Sender, email: ToSend, { link }: { link: string }): Written {
  const [about] = await by.db.select({ to: outgoingEmail.to, mailMessageId: outgoingEmail.mailMessageId }).from(outgoingEmail).where(stillToSend(email));
  if (!about) return null;
  return async () => {
    const from = await fromOf(by);
    return mailFrom(from, {
      ...about,
      automatic: "auto-generated",
      subject: `Your login for ${from.name} was locked`,
      parts: [
        "Someone entered the wrong password for your login 5 times, so we locked it for 15 minutes. If this wasn't you, choose a new password:",
        { button: "Choose a new password", link },
        "If it was you, wait 15 minutes and sign in again.",
      ],
    });
  };
}
