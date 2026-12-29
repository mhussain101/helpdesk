// The inbox (#84, docs/DESIGN.md "The list pane", "The open ticket"): the tickets in the list pane, most recently
// updated first, and the open ticket in the main pane. The Status and Sort menus choose which tickets the list shows
// and in what order, 50 to a page (#89); the choice is in the URL and stays as tickets are opened. Under 1024 px one shows at a time: the list, or the ticket with
// "Back to inbox". The header changes the status, priority, assignee and subject (#86), each a line in the thread;
// the composer under the thread adds replies and internal notes (#87). The customer panel (#88) is a pane beside the
// ticket from 1280 px, and a side sheet opened from the header under that. Straight after onboarding the inbox opens
// with "Reply to a sample ticket" over it (#90). A search (#91) shows its results in place of the list and its menus;
// a customer it finds opens here, in the main pane. A deleted ticket's address shows a bar with Undo in place of the
// ticket, and Deleted tickets, in Status, lists them all with Restore (#92). Held, the owner's last choice there, lists the
// messages that aren't tickets yet, and one opens in the main pane (#147).
import { cookies } from "next/headers";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import type { ReactNode } from "react";
import { AppFrame, ListFooter, Pane } from "@/components/app-frame";
import { Composer } from "@/components/composer";
import { CustomerButton, CustomerPanel, type CustomerPanelProps } from "@/components/customer-panel";
import { DeletedBar } from "@/components/deleted-ticket";
import { DeliveryMark } from "@/components/delivery-mark";
import { DeliveryNews } from "@/components/delivery-news";
import { NotSentLine } from "@/components/not-sent-line";
import { EmptyState } from "@/components/empty-state";
import { HeldListFocus, HeldMessageButtons } from "@/components/held-message";
import { HeldFilesLine, LeftOutLine, MessageFiles } from "@/components/file-chip";
import { FilesButton } from "@/components/files-sheet";
import { backIcon, Icon, lockIcon } from "@/components/icon";
import { ListMenu } from "@/components/list-menu";
import { DeletedRow, HeldMessageRow, TicketRow } from "@/components/list-rows";
import { NewTicket } from "@/components/new-ticket";
import { ReplyEmail } from "@/components/reply-email";
import { SampleReply } from "@/components/sample-reply";
import { SearchBox } from "@/components/search-box";
import { SearchAnnouncement, SearchResults } from "@/components/search-results";
import { TicketHeader } from "@/components/ticket-header";
import { CcTag } from "@/components/ticket-marks";
import { ButtonLink, linkClass, pageTitleClass } from "@/components/ui";
import { getMainDb } from "@/db/client";
import { CCS_MAX } from "@/db/workspace-schema";
import { frameAccount } from "@/features/app-frame/frame-account";
import { customerName, getCustomer } from "@/features/customers/customers";
import { isSampleCustomer } from "@/features/customers/sample-customer";
import type { HeldPlace } from "@/features/held-messages/actions";
import { heldList, HELD_REASON_LABELS, openHeldMessage, type HeldList, type OpenHeldMessage } from "@/features/held-messages/held-messages";
import { supportAddressesOf } from "@/features/receiving/own-addresses";
import { search } from "@/features/search/search";
import { searchText } from "@/features/search/search-text";
import { detailsAsk } from "@/features/details-request/details-request";
import { asksForHeld, INBOX_SORTS, INBOX_STATUSES, inboxHref, inboxView, statusName, type InboxSort, type InboxStatus, type InboxView } from "@/features/tickets/inbox-view";
import { goneIn, PRIORITY_LABELS, STATUS_LABELS } from "@/features/tickets/labels";
import { messageParts } from "@/features/tickets/message-text";
import { SAMPLE_SHEET_COOKIE } from "@/features/tickets/sample-sheet";
import {
  canBeSpam,
  canHaveCcs,
  canStayAsCc,
  deletedTicket,
  getTicket,
  inboxList,
  messageSender,
  otherTickets,
  sampleToReply,
  staffNames,
  ticketDate,
  ticketFiles,
  ticketTime,
  workspaceStaff,
  type InboxList,
  type OpenTicket,
  type StaffMember,
  type ThreadEntry,
  type ThreadMessage,
} from "@/features/tickets/tickets";
import { DAILY_EMAIL_LIMIT } from "@/features/customer-email/daily-limit";
import { emailsUsedToday } from "@/features/customer-email/customer-email";
import { requireWorkspace } from "@/features/workspaces/require-workspace";
import { isOwner } from "@/features/workspaces/workspaces";
import { fullPhone } from "@/lib/phone";
import { CustomerPage } from "../customers/customer-page";

const title = pageTitleClass;

/** A staff member's name, from their user ID. */
type Names = (id: string | null) => string;

/** What the URL asks the list for (#89): its status, sort and page, as written there, and a search (#91). */
export type InboxSearch = { status?: string; sort?: string; page?: string; q?: string };

/** A page's query string, as Next gives it. */
export type SearchParams = Promise<Record<string, string | string[] | undefined>>;

/** The list's status, sort, page and search as the URL writes them; one given twice counts as not given. */
export function inboxSearch(params: Awaited<SearchParams>): InboxSearch {
  const one = (value: string | string[] | undefined) => (typeof value === "string" ? value : undefined);
  return { status: one(params.status), sort: one(params.sort), page: one(params.page), q: one(params.q) };
}

type InboxScreenProps = { id?: string; customerId?: string; heldId?: string; asked?: InboxSearch };

/** id: the open ticket, if any; or customerId: the open customer; or heldId: the open held message. asked: the list's status, sort, page and search, from the URL. */
export async function InboxScreen({ id, customerId, heldId, asked = {} }: InboxScreenProps) {
  // Opening the workspace makes its database if it has none yet (a workspace from before #75).
  const inWorkspace = await requireWorkspace(id);
  const { db, staff: you, workspace } = inWorkspace;
  const timezone = workspace.timezone || "UTC";
  // The Held list is the owner's (#147); a held message always shows beside it.
  const by = { staffId: you.id, role: you.role };
  const held = asksForHeld(asked) || heldId !== undefined ? await heldList(db, by, asked.page) : null;
  const openHeld = heldId === undefined ? null : await openHeldMessage(db, by, heldId);
  if (heldId !== undefined && !openHeld) notFound();
  const query = searchText(asked.q ?? "");
  const heldView: InboxView & { page?: number; q: string } = { status: "held", sort: inboxView(asked).sort, page: held?.page, q: query };
  // It became a ticket, or is gone: the ticket, or the list, shows in its place (owner, 25 Dec 2026).
  if (openHeld?.state === "ticket") redirect(inboxHref(heldView, openHeld.ticketId));
  if (openHeld?.state === "gone") redirect(inboxHref(heldView));
  const message = openHeld?.message ?? null;
  // Another workspace's ticket isn't in this database, so it isn't found either.
  const open = id === undefined ? null : await getTicket(db, id);
  const deleted = id === undefined || open ? null : await deletedTicket(db, id);
  const openCustomer = customerId === undefined ? null : await getCustomer(db, customerId);
  if ((id !== undefined && !open && !deleted) || (customerId !== undefined && !openCustomer)) notFound();
  const staffByName = workspaceStaff(db);
  // Straight after onboarding a cookie names the sample ticket to reply to (#90); the sheet takes it as it opens.
  const sampleAsked = id !== undefined || openCustomer || message ? undefined : (await cookies()).get(SAMPLE_SHEET_COOKIE)?.value;
  const [{ account, details }, staff, list, results, others, sample, emailsUsed, canStay, ask, support] = await Promise.all([
    frameAccount(inWorkspace),
    staffByName,
    held ? null : staffByName.then((all) => inboxList(db, all, asked)),
    query ? search(db, query) : null,
    open ? otherTickets(db, open) : [],
    sampleAsked ? sampleToReply(db, sampleAsked) : null,
    open ? emailsUsedToday(db) : 0,
    open ? getMainDb().then((main) => canStayAsCc(db, { main, workspace }, open, open.customer)) : false,
    open ? detailsAsk(db, open.customer.id, timezone) : null,
    open ? supportAddressesOf(db) : null,
  ]);
  // The list as it is now, with another ticket open, or with a change to its status, sort, page or search.
  const view = { ...(list ? { status: list.status, sort: list.sort, page: list.page } : heldView), q: query };
  const nowOpen = message ? { held: message.id } : openCustomer ? { customer: openCustomer.id } : open?.id;
  const listHref = (change: Partial<InboxView & { page: number; q: string }> = {}, item: Parameters<typeof inboxHref>[1] = nowOpen) =>
    inboxHref({ ...view, ...change }, item);
  /** The list in this status, from its first page. A held message is only ever open beside the Held list. */
  const statusHref = (status: InboxStatus | null) => listHref({ status, page: 1 }, message && status !== "held" ? undefined : nowOpen);
  const statuses = [null, ...INBOX_STATUSES, "deleted" as const, ...(isOwner(you) ? ["held" as const] : [])];
  const showAllStatuses = (
    <ButtonLink href={statusHref(null)} look="outline" size="small">
      Show all statuses
    </ButtonLink>
  );
  const names: Names = staffNames(staff);
  // Who made a ticket, added a message or made a change: no staff member means ChatNow itself (the sample ticket, #90).
  const authors: Names = (staffId) => (staffId === null ? "ChatNow" : names(staffId));
  const panel: CustomerPanelProps | null = open && {
    ticketId: open.id,
    customer: {
      id: open.customer.id,
      name: customerName(open.customer),
      email: open.customer.email,
      phone: open.customer.phone && fullPhone(open.customer.phone),
      suspended: open.customer.suspendedAt !== null,
    },
    ask,
    keepAsCc: canStay ? { full: open.ccs.length >= CCS_MAX, ccs: open.ccs.map((cc) => cc.id) } : null,
    others: others.map(({ updatedAt, ...other }) => ({
      ...other,
      updated: { text: ticketTime(updatedAt, timezone), iso: updatedAt.toISOString() },
    })),
  };
  const backToInbox = <BackToInbox href={inboxHref(view)} />;
  const newTicket = <NewTicket staff={staff} you={{ id: you.id, name: names(you.id) }} />;

  return (
    <AppFrame current="inbox" account={account} details={details}>
      <Pane kind="list" label="Inbox" itemOpen={Boolean(nowOpen || deleted)}>
        <div className="flex flex-col gap-3 border-b border-line px-4 py-4">
          <div className="flex min-h-9 items-center justify-between gap-3">
            {/* With nothing open, "Inbox" is the screen's h1; beside an open ticket or customer it is the pane's h2. */}
            {nowOpen ? <h2 className="text-lg leading-tight font-semibold text-ink">Inbox</h2> : <h1 className={title}>Inbox</h1>}
            {newTicket}
          </div>
          <SearchBox value={query} />
          <SearchAnnouncement results={results} />
          {/* Not with a search, which looks in every status. Choosing a status or a sort goes back to the first page. */}
          {!results && (
            <div className="flex gap-2">
              <ListMenu
                label="Status"
                current={statusName(view.status)}
                items={statuses.map((status) => ({
                  label: status === null ? "All statuses" : status === "deleted" ? "Deleted tickets" : statusName(status),
                  href: statusHref(status),
                  chosen: status === view.status,
                  apart: status === "deleted",
                }))}
              />
              {/* Deleted tickets and Held have one order, the newest first; the sort chosen stays in the URL (owner, 24 Dec 2026). */}
              {list && list.status !== "deleted" && (
                <ListMenu
                  label="Sort"
                  current={INBOX_SORTS[list.sort].name}
                  align="right"
                  items={(Object.keys(INBOX_SORTS) as InboxSort[]).map((sort) => ({
                    label: INBOX_SORTS[sort].item,
                    href: listHref({ sort, page: 1 }),
                    chosen: sort === list.sort,
                  }))}
                />
              )}
            </div>
          )}
        </div>
        {results ? (
          <SearchResults
            query={query}
            results={results}
            under={nowOpen ? 2 : 1}
            open={openCustomer?.id ?? open?.id}
            ticketHref={(ticketId) => listHref({}, ticketId)}
            customerHref={(customer) => listHref({}, { customer })}
            clearHref={listHref({ q: "" })}
            names={names}
            timezone={timezone}
          />
        ) : held ? (
          <HeldListFocus ids={held.rows.map((row) => row.id)}>
            {held.total > 0 ? (
              <HeldRows list={held} selected={message?.id} asked={asked} href={listHref} timezone={timezone} />
            ) : (
              <EmptyState title="Nothing is held." action={showAllStatuses} />
            )}
          </HeldListFocus>
        ) : !list ? null : !list.anyTickets && list.status !== "deleted" ? (
          <EmptyState title="No tickets yet." action={newTicket}>
            When customers get in touch, their requests appear here.
          </EmptyState>
        ) : list.total > 0 ? (
          <TicketRows list={list} selected={open?.id} href={listHref} names={names} timezone={timezone} />
        ) : list.status ? (
          <EmptyState
            title={list.status === "deleted" ? "No deleted tickets." : `No ${STATUS_LABELS[list.status]} tickets.`}
            action={showAllStatuses}
          />
        ) : (
          // Tickets, but none to work on: "All statuses" leaves out Solved (owner, 23 Dec 2026).
          <EmptyState title="Every ticket is solved." action={newTicket}>
            Choose Solved in Status to see them.
          </EmptyState>
        )}
      </Pane>
      <Pane kind="main" label={message ? message.subject : openCustomer ? customerName(openCustomer) : open ? open.subject : held && !deleted ? "No message open" : "No ticket open"} itemOpen={Boolean(nowOpen || deleted)}>
        {deleted && (
          // Under 1024 px the list, with its h1, is hidden.
          <div className="px-4 pt-4 md:px-6 md:pt-5 lg:hidden">
            <h1 className="sr-only">No ticket open</h1>
            {backToInbox}
          </div>
        )}
        <DeletedBar id={id} deleted={deleted && { ...deleted, goneAt: { text: ticketTime(deleted.goneAt, timezone), iso: deleted.goneAt.toISOString() } }} />
        {message ? (
          <HeldMessagePage message={message} place={{ sort: asked.sort, page: asked.page, q: asked.q, open: true }} authors={authors} timezone={timezone} back={backToInbox} />
        ) : openCustomer ? (
          <CustomerPage customer={openCustomer} inWorkspace={inWorkspace} staff={staff} back={{ label: "Back to inbox", href: inboxHref(view) }} />
        ) : open && panel ? (
          <TicketPage ticket={open} panel={panel} staff={staff} names={names} authors={authors} timezone={timezone} emailsLeft={Math.max(0, DAILY_EMAIL_LIMIT - emailsUsed)} severalAddresses={support !== null && support.size > 1} maySpam={isOwner(you) && canBeSpam(open, open.customer)} back={backToInbox} ticketHref={(ticketId) => listHref({}, ticketId)} />
        ) : (
          <EmptyState title={held && !deleted ? "No message open." : "No ticket open."}>Choose one from the list.</EmptyState>
        )}
      </Pane>
      {panel && (
        <Pane kind="panel" label="Customer">
          <div className="flex min-h-[69px] items-center border-b border-line px-4 py-4">
            <h2 className="text-lg leading-tight font-semibold text-ink">Customer</h2>
          </div>
          <CustomerPanel key={panel.ticketId} {...panel} />
        </Pane>
      )}
      {sample && (
        <SampleReply id={sample.id}>
          <Message as="div" entry={sample.message} customer={sample.customer} authors={authors} timezone={timezone} />
        </SampleReply>
      )}
    </AppFrame>
  );
}

/** The rows, then "1–50 of 64" with Previous and Next where they go somewhere. href: the list as it is, with a ticket open or on a page. */
function TicketRows({
  list,
  selected,
  href,
  names,
  timezone,
}: {
  list: InboxList;
  selected?: string;
  href: (change: { page?: number }, ticketId?: string) => string;
  names: Names;
  timezone: string;
}) {
  return (
    <>
      <ul className="flex-1 divide-y divide-line overflow-y-auto">
        {list.rows.map((row) =>
          row.goneAt === null ? (
            <TicketRow key={row.id} row={row} href={href({}, row.id)} selected={row.id === selected} timezone={timezone}>
              {customerName(row.customer)} · {names(row.assigneeId)}
            </TicketRow>
          ) : (
            <DeletedRow key={row.id} row={row} goneAt={row.goneAt} timezone={timezone} href={href({}, row.id)} />
          ),
        )}
      </ul>
      <ListFooter
        from={list.from}
        to={list.to}
        total={list.total}
        previous={list.previous ? href({ page: list.previous }) : null}
        next={list.next ? href({ page: list.next }) : null}
      >
        {list.status === "deleted" ? "Deleted tickets stay 30 days, then they're gone for good." : undefined}
      </ListFooter>
    </>
  );
}

/** The held messages, then "1–50 of 64" as TicketRows. href: the list as it is, with a message open or on a page. */
function HeldRows({
  list,
  selected,
  asked,
  href,
  timezone,
}: {
  list: HeldList;
  selected?: string;
  asked: InboxSearch;
  href: (change: { page?: number }, item?: { held: string }) => string;
  timezone: string;
}) {
  return (
    <>
      <ul className="flex-1 divide-y divide-line overflow-y-auto">
        {list.rows.map((row) => (
          <HeldMessageRow
            key={row.id}
            row={row}
            href={href({}, { held: row.id })}
            selected={row.id === selected}
            place={{ sort: asked.sort, page: asked.page, open: row.id === selected }}
            timezone={timezone}
          />
        ))}
      </ul>
      <ListFooter
        from={list.from}
        to={list.to}
        total={list.total}
        previous={list.previous ? href({ page: list.previous }) : null}
        next={list.next ? href({ page: list.next }) : null}
      />
    </>
  );
}

/** The open held message (#147): when it came, its two buttons, who sent it and why it is held, then the message itself. */
function HeldMessagePage({ message, place, authors, timezone, back }: { message: OpenHeldMessage; place: HeldPlace; authors: Names; timezone: string; back: ReactNode }) {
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
        <h1 className={`${title} [overflow-wrap:anywhere]`}>{message.subject}</h1>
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

/** Under 1024 px, the way back to the list as it was, with nothing open. */
function BackToInbox({ href }: { href: string }) {
  return (
    <p className="text-sm lg:hidden">
      <Link href={href} className={`inline-flex min-h-11 items-center gap-1 ${linkClass}`}>
        <Icon path={backIcon} className="size-4.5" />
        Back to inbox
      </Link>
    </p>
  );
}

/** The open ticket: its header (with the menus and Edit) and the thread, which scroll, then the composer, which stays. */
function TicketPage({
  ticket,
  panel,
  staff,
  names,
  authors,
  timezone,
  emailsLeft,
  severalAddresses,
  maySpam,
  back,
  ticketHref,
}: {
  ticket: OpenTicket;
  panel: CustomerPanelProps;
  staff: StaffMember[];
  /** An assignee's name: none is "Unassigned". */
  names: Names;
  /** Who did something: none is "ChatNow". */
  authors: Names;
  timezone: string;
  /** How many of today's emails to customers are left (#143). */
  emailsLeft: number;
  /** The helpdesk has more than one support address, so the first message says which it was written to (#203). */
  severalAddresses: boolean;
  /** Whether the ticket can be marked as spam here (#187). */
  maySpam: boolean;
  /** "Back to inbox". */
  back: ReactNode;
  /** Another ticket's address, with the list as it is. */
  ticketHref: (id: string) => string;
}) {
  // A former staff member still assigned stays in the menu, so it shows who has the ticket.
  const assignees =
    ticket.assigneeId === null || staff.some((s) => s.id === ticket.assigneeId)
      ? staff
      : [...staff, { id: ticket.assigneeId, name: names(ticket.assigneeId) }];
  const came = ticket.source === "staff" ? null : CAME[ticket.source];
  const deliveries = Object.fromEntries(ticket.thread.flatMap((entry) => (entry.kind === "message" && entry.type === "reply" ? [[entry.id, entry.delivery]] : [])));
  const files = ticketFiles(ticket, authors).map(({ at, ...file }) => ({ ...file, at: { text: ticketTime(at, timezone), iso: at.toISOString() } }));
  const firstMessage = ticket.thread.find((entry) => entry.kind === "message");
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
              <Message key={entry.id} entry={entry} customer={customerName(ticket.customer)} customerSuspended={panel.customer.suspended} came={came} writtenTo={severalAddresses && entry === firstMessage ? entry.writtenTo : null} authors={authors} timezone={timezone} />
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
        sample={isSampleCustomer(ticket.customer.email)}
        emailsLeft={emailsLeft}
        customer={panel.customer}
        ccs={canHaveCcs(ticket, ticket.customer) ? ticket.ccs.map((cc) => ({ id: cc.id, name: customerName(cc), suspended: cc.suspended })) : null}
        threadId="conversation"
        latest={ticket.thread.at(-1)!.id}
      />
    </>
  );
}

/** How a ticket its customer started came, on the web form (#144) or by email (#148): in its header and history, and on its first message. Every message sent by email says so too (#149). */
const CAME = {
  web_form: { how: "from the web form", label: "From the web form" },
  email: { how: "by email", label: "By email" },
};
type Came = (typeof CAME)[keyof typeof CAME];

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
function Message({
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
  came?: Came | null;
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
          <span className="text-sm font-semibold text-ink">{messageSender(entry, customer, authors)}</span>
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

/**
 * A history line's words (TKT-02, owner 23 Dec 2026): "**Aisha Khan** created the ticket" (or deleted, or restored), "**Tom Baker** created the ticket from the web form" (#144) or "… by email" (#148), "**Priya Shah** made the ticket from a held message" (#147), or "**Aisha Khan** changed
 * status from **New** to **Pending**", and the same for priority, assignee, subject and customer. A customer's emailed reply
 * (#149): "**Tom Baker** replied, so status changed from **Pending** to **Open**"; and on the new ticket of one that
 * couldn't join the ticket it answered, "**Sam Lee** sent this in reply to ticket **#101**", a link while that ticket exists.
 * With the old customer kept as a CC (#194): "**Priya Shah** changed customer from **Tom Baker** to **Ana Diaz** and kept **Tom Baker** as a CC".
 * A CC (#192): "**Priya Shah** added **Sam Lee** as a CC" or "… removed **Sam Lee** from the CCs". By email (#193): "**Tom Baker**
 * copied in **Sam Lee** and **Ana Diaz**", and "**Lee Wong** wasn't added as a CC: a ticket can have at most 10".
 * A bounce (#151): "A reply couldn't be delivered, so status changed from **Pending** to **Open**".
 */
function HistoryLine({
  entry,
  came,
  names,
  authors,
  ticketHref,
}: {
  entry: Exclude<ThreadEntry, { kind: "message" }>;
  came: Came | null;
  names: Names;
  authors: Names;
  ticketHref: (id: string) => string;
}) {
  if (entry.kind === "in_reply_to") {
    const { number, id } = entry.ticket;
    return (
      <>
        <span className="font-semibold text-ink">{entry.customer}</span> sent this in reply to ticket{" "}
        {id === null ? (
          <span className="font-semibold text-ink">#{number}</span>
        ) : (
          <Link href={ticketHref(id)} className={linkClass}>
            #{number}
          </Link>
        )}
      </>
    );
  }
  if (entry.kind === "copied_in") {
    // "Sam Lee, Ana Diaz and Lee Wong", each name in bold.
    const listed = new Intl.ListFormat("en-GB").formatToParts(entry.ccs);
    return (
      <>
        <span className="font-semibold text-ink">{entry.customer}</span> copied in{" "}
        {listed.map(({ type, value }, i) =>
          type === "element" ? (
            <span key={i} className="font-semibold text-ink">
              {value}
            </span>
          ) : (
            value
          ),
        )}
      </>
    );
  }
  if (entry.kind === "cc_left_out") {
    return (
      <>
        <span className="font-semibold text-ink">{entry.name}</span> wasn&apos;t added as a CC: a ticket can have at most {CCS_MAX}
      </>
    );
  }
  if (entry.kind === "undelivered") {
    return (
      <>
        A reply couldn&apos;t be delivered, so status changed from <span className="font-semibold text-ink">{STATUS_LABELS[entry.from]}</span> to{" "}
        <span className="font-semibold text-ink">{STATUS_LABELS[entry.to]}</span>
      </>
    );
  }
  const customer = entry.kind === "created" || entry.kind === "changed" ? entry.customer : null;
  const actor = <span className="font-semibold text-ink">{customer ?? authors(entry.actorId)}</span>;
  if (entry.kind === "let_through") return <>{actor} made the ticket from a held message</>;
  if (entry.kind === "marked_as_spam") return <>{actor} marked the ticket as spam</>;
  if (entry.kind === "cc_added" || entry.kind === "cc_removed") {
    const cc = <span className="font-semibold text-ink">{entry.cc}</span>;
    return entry.kind === "cc_added" ? (
      <>
        {actor} added {cc} as a CC
      </>
    ) : (
      <>
        {actor} removed {cc} from the CCs
      </>
    );
  }
  if (entry.kind !== "changed") {
    return (
      <>
        {actor} {entry.kind} the ticket{customer !== null && came && ` ${came.how}`}
      </>
    );
  }
  const word = (value: string | null) => {
    switch (entry.field) {
      case "status":
        return STATUS_LABELS[value as keyof typeof STATUS_LABELS];
      case "priority":
        return PRIORITY_LABELS[value as keyof typeof PRIORITY_LABELS];
      case "assignee":
        return names(value);
      case "subject":
      case "customer":
        return value;
    }
  };
  return (
    <>
      {actor} {customer !== null && "replied, so "}
      {customer === null ? `changed ${entry.field}` : `${entry.field} changed`} from <span className="font-semibold text-ink">{word(entry.from)}</span> to{" "}
      <span className="font-semibold text-ink">{word(entry.to)}</span>
      {entry.keptAsCc && (
        <>
          {" "}
          and kept <span className="font-semibold text-ink">{word(entry.from)}</span> as a CC
        </>
      )}
    </>
  );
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

