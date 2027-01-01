// What is open in the inbox's main pane (docs/DESIGN.md "The open ticket", "The Held list"): a ticket, or a held message (#147), and the
// messages and history lines in them. What a ticket's page is given is decided in features/tickets/inbox-page.ts.
import Link from "next/link";
import type { ReactNode } from "react";
import { customerName } from "@/features/customers/customers";
import type { HeldPlace } from "@/features/held-messages/actions";
import { HELD_REASON_LABELS, type OpenHeldMessage } from "@/features/held-messages/held-messages";
import { historyWords, type HistoryEntry } from "@/features/tickets/history-words";
import type { Names, TicketPageData } from "@/features/tickets/inbox-page";
import { CAME, goneIn, type CameBy } from "@/features/tickets/labels";
import { messageParts } from "@/features/tickets/message-text";
import { messageSender, ticketDate, ticketFiles, ticketTime, type ThreadMessage } from "@/features/tickets/tickets";
import { Composer } from "./composer";
import { CustomerButton, type CustomerPanelProps } from "./customer-panel";
import { DeliveryMark } from "./delivery-mark";
import { DeliveryNews } from "./delivery-news";
import { HeldFilesLine, LeftOutLine, MessageFiles } from "./file-chip";
import { FilesButton } from "./files-sheet";
import { HeldMessageButtons } from "./held-message";
import { backIcon, Icon, lockIcon } from "./icon";
import { NotSentLine } from "./not-sent-line";
import { ReplyEmail } from "./reply-email";
import { TicketHeader } from "./ticket-header";
import { CcTag } from "./ticket-marks";
import { linkClass, pageTitleClass } from "./ui";

/** Under 1024 px, the way back to the list as it was, with nothing open. */
export function BackToInbox({ href }: { href: string }) {
  return (
    <p className="text-sm lg:hidden">
      <Link href={href} className={`inline-flex min-h-11 items-center gap-1 ${linkClass}`}>
        <Icon path={backIcon} className="size-4.5" />
        Back to inbox
      </Link>
    </p>
  );
}

/** The open held message (#147): when it came, its two buttons, who sent it and why it is held, then the message itself. */
export function HeldMessagePage({ message, place, authors, timezone, back }: { message: OpenHeldMessage; place: HeldPlace; authors: Names; timezone: string; back: ReactNode }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-4 py-4 md:px-6 md:py-5">
      {back}
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
          <p className="text-[13px] text-muted">
            Held · <time dateTime={message.receivedAt.toISOString()}>{ticketTime(message.receivedAt, timezone)}</time>
          </p>
          <HeldMessageButtons key={message.id} id={message.id} place={place} />
        </div>
        <h1 className={`${pageTitleClass} [overflow-wrap:anywhere]`}>{message.subject}</h1>
        <p className="text-sm text-ink [overflow-wrap:anywhere]">
          {message.senderName && (
            <>
              <span className="font-semibold">{message.senderName}</span> ·{" "}
            </>
          )}
          {message.senderEmail}
        </p>
        <p className="text-[13px] text-muted">
          <span className="text-ink">{HELD_REASON_LABELS[message.reason]}</span> · Deleted for good {goneIn(message.daysLeft)}
        </p>
      </div>
      <div className="border-t border-line pt-5">
        <Message
          as="div"
          entry={{ kind: "message", type: "customer", id: message.id, body: message.body, addedBy: null, at: message.receivedAt, delivery: null, byEmail: message.byEmail, writtenTo: null, cc: null, files: [], leftOut: message.leftOut }}
          heldFiles={message.files}
          customer={message.senderName || message.senderEmail}
          came={CAME.web_form}
          authors={authors}
          timezone={timezone}
        />
      </div>
    </div>
  );
}

/** The open ticket: its header (with the menus and Edit) and the thread, which scroll, then the composer, which stays. */
export function TicketPage({
  open: { ticket, assignees, came, writtenTo, maySpam, composer },
  panel,
  names,
  authors,
  timezone,
  back,
  ticketHref,
}: {
  open: TicketPageData;
  /** Its customer, with the times written out. */
  panel: CustomerPanelProps;
  names: Names;
  authors: Names;
  timezone: string;
  /** "Back to inbox". */
  back: ReactNode;
  /** Another ticket's address, with the list as it is. */
  ticketHref: (id: string) => string;
}) {
  const deliveries = Object.fromEntries(ticket.thread.flatMap((entry) => (entry.kind === "message" && entry.type === "reply" ? [[entry.id, entry.delivery]] : [])));
  const files = ticketFiles(ticket, authors).map(({ at, ...file }) => ({ ...file, at: { text: ticketTime(at, timezone), iso: at.toISOString() } }));
  const undelivered = ticket.thread.findLast((entry) => entry.kind === "undelivered");
  return (
    <>
      <DeliveryNews key={`news-${ticket.id}`} deliveries={deliveries} latest={undelivered?.id}>
        {undelivered && <HistoryLine entry={undelivered} came={came} names={names} authors={authors} ticketHref={ticketHref} />}
      </DeliveryNews>
      <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-4 py-4 md:px-6 md:py-5">
        {back}
        <TicketHeader
          id={ticket.id}
          number={ticket.number}
          created={{ date: ticketDate(ticket.createdAt, timezone), iso: ticket.createdAt.toISOString(), how: came ? came.how : `by ${authors(ticket.createdBy)}` }}
          subject={ticket.subject}
          status={ticket.status}
          priority={ticket.priority}
          assigneeId={ticket.assigneeId}
          assignees={assignees}
          maySpam={maySpam}
          files={files.length > 0 && <FilesButton key={ticket.id} files={files} />}
        >
          <CustomerButton key={ticket.id} {...panel} />
        </TicketHeader>
        <ol id="conversation" aria-label="Conversation" className="flex flex-col gap-4 border-t border-line pt-5">
          {ticket.thread.map((entry) =>
            entry.kind === "message" ? (
              <Message key={entry.id} entry={entry} customer={customerName(ticket.customer)} customerSuspended={panel.customer.suspended} came={came} writtenTo={writtenTo?.messageId === entry.id ? writtenTo.address : null} authors={authors} timezone={timezone} />
            ) : (
              <li key={entry.id} className="text-center text-[13px] text-muted [overflow-wrap:anywhere]">
                <HistoryLine entry={entry} came={came} names={names} authors={authors} ticketHref={ticketHref} /> · <time dateTime={entry.at.toISOString()}>{ticketTime(entry.at, timezone)}</time>
              </li>
            ),
          )}
        </ol>
      </div>
      <Composer
        key={ticket.id}
        id={ticket.id}
        status={ticket.status}
        {...composer}
        customer={panel.customer}
        threadId="conversation"
        latest={ticket.thread.at(-1)!.id}
      />
    </>
  );
}

const messageLook = {
  customer: "bg-message-fill",
  reply: "border border-line bg-surface",
  note: "border border-note-edge bg-note-fill",
};

/**
 * A message in the thread. The customer's own says who typed it in, or how it came (CAME), and a CC's has their name with a "CC" tag (#193); a public reply has the mark of what became of its
 * email (#142, #250), and a line when it wasn't sent; an internal note has a lock and the words "Internal note", so the two never differ by colour alone (WS-03).
 * Its files (#195) are under the text, then those left out of a customer's email (#198). heldFiles: a held message's, only named.
 * as: "div" for a message shown on its own, outside the thread's list (the sample ticket's sheet, #90; a held message, #147).
 */
export function Message({
  as: Tag = "li",
  entry,
  customer,
  customerSuspended = false,
  came = null,
  heldFiles = [],
  writtenTo = null,
  authors,
  timezone,
}: {
  as?: "li" | "div";
  entry: ThreadMessage;
  customer: string;
  customerSuspended?: boolean;
  /** How the ticket came, unless staff made it: a customer's message that nobody typed in, and that isn't an email, came the same way. */
  came?: CameBy | null;
  heldFiles?: OpenHeldMessage["files"];
  /** The address its email was written to, where that is to be shown (#203). */
  writtenTo?: string | null;
  authors: Names;
  timezone: string;
}) {
  return (
    <ReplyEmail>
      <Tag className={`flex flex-col gap-1.5 rounded-xl px-4 py-3 ${messageLook[entry.type]}`}>
        {entry.type === "note" && (
          <p className="flex items-center gap-1.5 text-[13px] font-semibold text-note-text">
            <Icon path={lockIcon} className="size-4" />
            Internal note
          </p>
        )}
        <div className="relative flex flex-wrap items-baseline gap-x-2">
          <span className="min-w-0 text-sm font-semibold text-ink [overflow-wrap:anywhere]">{messageSender(entry, customer, authors)}</span>
          {entry.cc !== null && <CcTag />}
          <time dateTime={entry.at.toISOString()} className="text-[13px] text-muted">
            {ticketTime(entry.at, timezone)}
          </time>
          {entry.type === "reply" && <DeliveryMark delivery={entry.delivery} />}
        </div>
        <MessageBody text={entry.body} />
        <MessageFiles files={entry.files} />
        <HeldFilesLine files={heldFiles} />
        <LeftOutLine leftOut={entry.leftOut} />
        {entry.type === "customer" && (
          <p className="text-[13px] text-muted [overflow-wrap:anywhere]">{entry.byEmail ? `${CAME.email.label}${writtenTo === null ? "" : ` to ${writtenTo}`}` : came && entry.addedBy === null ? came.label : `Added by ${authors(entry.addedBy)}`}</p>
        )}
        {entry.type === "reply" && <NotSentLine messageId={entry.id} delivery={entry.delivery} customerSuspended={customerSuspended} />}
      </Tag>
    </ReplyEmail>
  );
}

/** A history line (TKT-02): its words (historyWords), with the names and values in bold, and the ticket it is about a link while that ticket exists. */
function HistoryLine({
  entry,
  came,
  names,
  authors,
  ticketHref,
}: {
  entry: HistoryEntry;
  came: CameBy | null;
  names: Names;
  authors: Names;
  ticketHref: (id: string) => string;
}) {
  return historyWords(entry, { names, authors, came }).map((part, i) => {
    if (typeof part === "string") return part;
    if ("ticket" in part && part.ticket.id !== null) {
      return (
        <Link key={i} href={ticketHref(part.ticket.id)} className={linkClass}>
          #{part.ticket.number}
        </Link>
      );
    }
    return (
      <span key={i} className="font-semibold text-ink">
        {"ticket" in part ? `#${part.ticket.number}` : part.strong}
      </span>
    );
  });
}

/** Plain text with its line breaks; web addresses are links that open in a new tab and tell that page nothing. */
function MessageBody({ text }: { text: string }) {
  return (
    <p className="text-[15px] whitespace-pre-wrap text-ink [overflow-wrap:anywhere]">
      {messageParts(text).map((part, i) =>
        part.href ? (
          <a key={i} href={part.href} target="_blank" rel="noopener noreferrer nofollow" className={linkClass}>
            {part.text}
          </a>
        ) : (
          part.text
        ),
      )}
    </p>
  );
}
