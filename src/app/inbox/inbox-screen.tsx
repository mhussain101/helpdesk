// The inbox (#84, docs/DESIGN.md "The list pane", "The open ticket"): the tickets in the list pane, most recently
// updated first, and the open ticket in the main pane. The Status and Sort menus choose which tickets the list shows
// and in what order, 50 to a page (#89); the choice is in the URL and stays as tickets are opened. Under 1024 px one shows at a time: the list, or the ticket with
// "Back to inbox". The header changes the status, priority, assignee and subject (#86), each a line in the thread;
// the composer under the thread adds replies and internal notes (#87). The customer panel (#88) is a pane beside the
// ticket from 1280 px, and a side sheet opened from the header under that. Straight after onboarding the inbox opens
// with "Reply to a sample ticket" over it (#90). A search (#91) shows its results in place of the list and its menus;
// a customer it finds opens here, in the main pane. A deleted ticket's address shows a bar with Undo in place of the
// ticket, and Deleted tickets, the last choice in Status, lists them all with Restore (#92).
import { cookies } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { AppFrame, EmptyState, ListFooter, Pane } from "@/components/app-frame";
import { Composer } from "@/components/composer";
import { CustomerButton, CustomerPanel, type CustomerPanelProps } from "@/components/customer-panel";
import { DeletedBar } from "@/components/deleted-ticket";
import { DeliveryLine } from "@/components/delivery-line";
import { Icon, lockIcon } from "@/components/icon";
import { ListMenu } from "@/components/list-menu";
import { DeletedRow, TicketRow } from "@/components/list-rows";
import { NewTicket } from "@/components/new-ticket";
import { SampleReply } from "@/components/sample-reply";
import { SearchBox } from "@/components/search-box";
import { SearchAnnouncement, SearchResults } from "@/components/search-results";
import { TicketHeader } from "@/components/ticket-header";
import { linkClass, pageTitleClass, smallButtonClass } from "@/components/ui";
import { getDb } from "@/db/client";
import { frameAccount } from "@/features/app-frame/frame-account";
import { customerName, getCustomer } from "@/features/customers/customers";
import { isSampleCustomer } from "@/features/customers/sample-customer";
import { search } from "@/features/search/search";
import { searchText } from "@/features/search/search-text";
import { INBOX_SORTS, INBOX_STATUSES, inboxHref, statusName, type InboxSort, type InboxView } from "@/features/tickets/inbox-view";
import { PRIORITY_LABELS, STATUS_LABELS } from "@/features/tickets/labels";
import { messageParts } from "@/features/tickets/message-text";
import { SAMPLE_SHEET_COOKIE } from "@/features/tickets/sample-sheet";
import {
  deletedTicket,
  getTicket,
  inboxList,
  otherTickets,
  sampleToReply,
  staffNames,
  ticketDate,
  ticketTime,
  workspaceStaff,
  type InboxList,
  type OpenTicket,
  type StaffMember,
  type ThreadEntry,
  type ThreadMessage,
} from "@/features/tickets/tickets";
import { DAILY_EMAIL_LIMIT } from "@/features/workspace-mail/daily-limit";
import { emailsUsedToday } from "@/features/workspace-mail/workspace-mail";
import { requireWorkspace } from "@/features/workspaces/require-workspace";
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

/** id: the open ticket, if any; or customerId: the open customer. asked: the list's status, sort, page and search, from the URL. */
export async function InboxScreen({ id, customerId, asked = {} }: { id?: string; customerId?: string; asked?: InboxSearch }) {
  // Opening the workspace makes its database if it has none yet (a workspace from before #75).
  const inWorkspace = await requireWorkspace();
  const { db, staff: you, workspace } = inWorkspace;
  // Another workspace's ticket isn't in this database, so it isn't found either.
  const open = id === undefined ? null : await getTicket(db, id);
  const deleted = id === undefined || open ? null : await deletedTicket(db, id);
  const openCustomer = customerId === undefined ? null : await getCustomer(db, customerId);
  if ((id !== undefined && !open && !deleted) || (customerId !== undefined && !openCustomer)) notFound();
  const query = searchText(asked.q ?? "");
  const staffByName = workspaceStaff(await getDb(), workspace.id);
  // Straight after onboarding a cookie names the sample ticket to reply to (#90); the sheet takes it as it opens.
  const sampleAsked = id !== undefined || openCustomer ? undefined : (await cookies()).get(SAMPLE_SHEET_COOKIE)?.value;
  const [{ account, details }, staff, list, results, others, sample, emailsUsed] = await Promise.all([
    frameAccount(inWorkspace),
    staffByName,
    staffByName.then((all) => inboxList(db, all, asked)),
    query ? search(db, query) : null,
    open ? otherTickets(db, open) : [],
    sampleAsked ? sampleToReply(db, sampleAsked) : null,
    open ? emailsUsedToday(db) : 0,
  ]);
  // The list as it is now, with another ticket open, or with a change to its status, sort, page or search.
  const view = { status: list.status, sort: list.sort, page: list.page, q: query };
  const nowOpen = openCustomer ? { customer: openCustomer.id } : open?.id;
  const listHref = (change: Partial<InboxView & { page: number; q: string }> = {}, item: Parameters<typeof inboxHref>[1] = nowOpen) =>
    inboxHref({ ...view, ...change }, item);
  const names: Names = staffNames(staff);
  // Who made a ticket, added a message or made a change: no staff member means ChatNow itself (the sample ticket, #90).
  const authors: Names = (staffId) => (staffId === null ? "ChatNow" : names(staffId));
  const timezone = workspace.timezone || "UTC";
  const panel: CustomerPanelProps | null = open && {
    ticketId: open.id,
    customer: {
      id: open.customer.id,
      name: customerName(open.customer),
      email: open.customer.email,
      phone: open.customer.phone && fullPhone(open.customer.phone),
    },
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
                current={statusName(list.status)}
                items={[null, ...INBOX_STATUSES, "deleted" as const].map((status) => ({
                  label: status === "deleted" ? "Deleted tickets" : status ? STATUS_LABELS[status] : "All statuses",
                  href: listHref({ status, page: 1 }),
                  chosen: status === list.status,
                  apart: status === "deleted",
                }))}
              />
              {/* Deleted tickets has one order, the last deleted first; the sort chosen stays in the URL (owner, 24 Dec 2026). */}
              {list.status !== "deleted" && (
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
        ) : !list.anyTickets && list.status !== "deleted" ? (
          <EmptyState title="No tickets yet." action={newTicket}>
            When customers get in touch, their requests appear here.
          </EmptyState>
        ) : list.total > 0 ? (
          <TicketRows list={list} selected={open?.id} href={listHref} names={names} timezone={timezone} />
        ) : list.status ? (
          <EmptyState
            title={list.status === "deleted" ? "No deleted tickets." : `No ${STATUS_LABELS[list.status]} tickets.`}
            action={
              <Link href={listHref({ status: null, page: 1 })} className={smallButtonClass("outline")}>
                Show all statuses
              </Link>
            }
          />
        ) : (
          // Tickets, but none to work on: "All statuses" leaves out Solved (owner, 23 Dec 2026).
          <EmptyState title="Every ticket is solved." action={newTicket}>
            Choose Solved in Status to see them.
          </EmptyState>
        )}
      </Pane>
      <Pane kind="main" label={openCustomer ? customerName(openCustomer) : open ? open.subject : "No ticket open"} itemOpen={Boolean(nowOpen || deleted)}>
        {deleted && (
          // Under 1024 px the list, with its h1, is hidden.
          <div className="px-4 pt-4 md:px-6 md:pt-5 lg:hidden">
            <h1 className="sr-only">No ticket open</h1>
            {backToInbox}
          </div>
        )}
        <DeletedBar id={id} deleted={deleted && { ...deleted, goneAt: { text: ticketTime(deleted.goneAt, timezone), iso: deleted.goneAt.toISOString() } }} />
        {openCustomer ? (
          <CustomerPage customer={openCustomer} inWorkspace={inWorkspace} staff={staff} back={{ label: "Back to inbox", href: inboxHref(view) }} />
        ) : open && panel ? (
          <TicketPage ticket={open} panel={panel} staff={staff} names={names} authors={authors} timezone={timezone} limitUsed={emailsUsed >= DAILY_EMAIL_LIMIT} back={backToInbox} />
        ) : (
          <EmptyState title="No ticket open.">Choose one from the list.</EmptyState>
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

/** Under 1024 px, the way back to the list as it was, with nothing open. */
function BackToInbox({ href }: { href: string }) {
  return (
    <p className="text-sm lg:hidden">
      <Link href={href} className={`inline-flex min-h-11 items-center gap-1 ${linkClass}`}>
        <Icon path="M15 6l-6 6 6 6" className="size-4.5" />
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
  limitUsed,
  back,
}: {
  ticket: OpenTicket;
  panel: CustomerPanelProps;
  staff: StaffMember[];
  /** An assignee's name: none is "Unassigned". */
  names: Names;
  /** Who did something: none is "ChatNow". */
  authors: Names;
  timezone: string;
  /** Today's emails to customers are used up (#143). */
  limitUsed: boolean;
  /** "Back to inbox". */
  back: ReactNode;
}) {
  // A former staff member still assigned stays in the menu, so it shows who has the ticket.
  const assignees =
    ticket.assigneeId === null || staff.some((s) => s.id === ticket.assigneeId)
      ? staff
      : [...staff, { id: ticket.assigneeId, name: names(ticket.assigneeId) }];
  const fromWebForm = ticket.source === "web_form";
  return (
    <>
      <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-4 py-4 md:px-6 md:py-5">
        {back}
        <TicketHeader
          id={ticket.id}
          number={ticket.number}
          created={{ date: ticketDate(ticket.createdAt, timezone), iso: ticket.createdAt.toISOString(), how: fromWebForm ? FROM_WEB_FORM : `by ${authors(ticket.createdBy)}` }}
          subject={ticket.subject}
          status={ticket.status}
          priority={ticket.priority}
          assigneeId={ticket.assigneeId}
          assignees={assignees}
        >
          <CustomerButton key={ticket.id} {...panel} />
        </TicketHeader>
        <ol id="conversation" aria-label="Conversation" className="flex flex-col gap-4 border-t border-line pt-5">
          {ticket.thread.map((entry) =>
            entry.kind === "message" ? (
              <Message key={entry.id} entry={entry} customer={customerName(ticket.customer)} fromWebForm={fromWebForm} authors={authors} timezone={timezone} />
            ) : (
              <li key={entry.id} className="text-center text-[13px] text-muted [overflow-wrap:anywhere]">
                <HistoryLine entry={entry} names={names} authors={authors} /> · <time dateTime={entry.at.toISOString()}>{ticketTime(entry.at, timezone)}</time>
              </li>
            ),
          )}
        </ol>
      </div>
      <Composer
        key={ticket.id}
        id={ticket.id}
        status={ticket.status}
        emailTo={isSampleCustomer(ticket.customer.email) ? null : ticket.customer.email}
        limitUsed={limitUsed}
        threadId="conversation"
        latest={ticket.thread.at(-1)!.id}
      />
    </>
  );
}

/** How a ticket a customer sent on the web form came (#144): in its header, its history and, as a sentence, its first message. */
const FROM_WEB_FORM = "from the web form";

const messageLook = {
  customer: "bg-message-fill",
  reply: "border border-line bg-surface",
  note: "border border-note-edge bg-note-fill",
};

/**
 * A message in the thread. The customer's own says who typed it in, or that it came from the web form; a public reply ends with what became of its
 * email (#142); an internal note has a lock and the words "Internal note", so the two never differ by colour alone (WS-03).
 * as: "div" for a message shown on its own, outside the thread's list (the sample ticket's sheet, #90).
 */
function Message({
  as: Tag = "li",
  entry,
  customer,
  fromWebForm = false,
  authors,
  timezone,
}: {
  as?: "li" | "div";
  entry: ThreadMessage;
  customer: string;
  /** Whether the ticket came from the web form: then a customer's message nobody typed in did too. */
  fromWebForm?: boolean;
  authors: Names;
  timezone: string;
}) {
  return (
    <Tag className={`flex flex-col gap-1.5 rounded-xl px-4 py-3 ${messageLook[entry.type]}`}>
      {entry.type === "note" && (
        <p className="flex items-center gap-1.5 text-[13px] font-semibold text-note-text">
          <Icon path={lockIcon} className="size-4" />
          Internal note
        </p>
      )}
      <p className="flex flex-wrap items-baseline gap-x-2">
        <span className="text-sm font-semibold text-ink">{entry.type === "customer" ? customer : authors(entry.addedBy)}</span>
        <time dateTime={entry.at.toISOString()} className="text-[13px] text-muted">
          {ticketTime(entry.at, timezone)}
        </time>
      </p>
      <MessageBody text={entry.body} />
      {entry.type === "customer" && (
        <p className="text-[13px] text-muted">{fromWebForm && entry.addedBy === null ? "From the web form" : `Added by ${authors(entry.addedBy)}`}</p>
      )}
      {entry.type === "reply" && <DeliveryLine messageId={entry.id} delivery={entry.delivery} />}
    </Tag>
  );
}

/**
 * A history line's words (TKT-02, owner 23 Dec 2026): "**Aisha Khan** created the ticket" (or deleted, or restored), "**Tom Baker** created the ticket from the web form" (#144), or "**Aisha Khan** changed
 * status from **New** to **Pending**", and the same for priority, assignee, subject and customer.
 */
function HistoryLine({ entry, names, authors }: { entry: Exclude<ThreadEntry, { kind: "message" }>; names: Names; authors: Names }) {
  const customer = entry.kind === "created" ? entry.customer : null;
  const actor = <span className="font-semibold text-ink">{customer ?? authors(entry.actorId)}</span>;
  if (entry.kind !== "changed") {
    return (
      <>
        {actor} {entry.kind} the ticket{customer !== null && ` ${FROM_WEB_FORM}`}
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
      {actor} changed {entry.field} from <span className="font-semibold text-ink">{word(entry.from)}</span> to{" "}
      <span className="font-semibold text-ink">{word(entry.to)}</span>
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

