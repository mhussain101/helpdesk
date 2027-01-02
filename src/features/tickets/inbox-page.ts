// What the inbox shows (#311, WS-03, TKT-02): the list, its menus or why it is empty, what is open, and where every link goes.
// The screen (src/app/inbox/inbox-screen.tsx) only draws it. Times stay dates, for the screen to write in the workspace's time zone.
import type { ListMenuItem } from "@/components/list-menu";
import type { CustomerPanelProps } from "@/components/customer-panel";
import { getMainDb, type MainDb } from "@/db/client";
import { CCS_MAX } from "@/db/workspace-schema";
import { emailsToday } from "@/features/customer-email/customer-email";
import { loginSince } from "@/features/customer-logins/customer-logins";
import { customerName, getCustomer, type Customer } from "@/features/customers/customers";
import { isSampleCustomer } from "@/features/customers/sample-customer";
import { detailsAsk } from "@/features/details-request/details-request";
import { heldList, openHeldMessage, type HeldList, type OpenHeldMessage } from "@/features/held-messages/held-messages";
import { supportAddressesOf } from "@/features/receiving/own-addresses";
import { search, type SearchResults } from "@/features/search/search";
import { searchText } from "@/features/search/search-text";
import { may } from "@/features/workspaces/permissions";
import type { StaffInWorkspace } from "@/features/workspaces/workspaces";
import { fullPhone } from "@/lib/phone";
import { asksForHeld, INBOX_SORTS, INBOX_STATUSES, inboxHref, inboxView, statusName, type InboxSearch, type InboxSort, type InboxStatus, type InboxView } from "./inbox-view";
import { CAME, STATUS_LABELS, type CameBy } from "./labels";
import { canStayAsCc } from "./ccs";
import { otherTickets, type CustomerTicket } from "./customer-tickets";
import { deletedTicket, type DeletedTicket } from "./deleted-tickets";
import { inboxList, type InboxList } from "./inbox-list";
import { getTicket, type OpenTicket } from "./open-ticket";
import { canBeSpam, canHaveCcs } from "./sample-ticket";
import { sampleToReply, type SampleToReply } from "./sample-to-reply";
import { staffNames, workspaceStaff, type StaffMember } from "./staff";

/**
 * What the address asks for. id: the open ticket, if any; or customerId: the open customer; or heldId: the open held message.
 * asked: the list's status, sort, page and search. sampleAsked: the sample ticket that a cookie asks to reply to (#90).
 */
export type InboxAsked = { id?: string; customerId?: string; heldId?: string; asked?: InboxSearch; sampleAsked?: string };

/** A staff member's name, from their user ID. */
export type Names = (id: string | null) => string;

/** A page of tickets, or of the messages that aren't tickets yet (#147), with the sort to go back to. */
type List = InboxList | (HeldList & { status: "held"; sort: InboxSort });

/** What stands in an empty list's place. action: the button under it. */
export type EmptyInbox = { title: string; text?: string; action: "new ticket" | "show all statuses" };

/** One of the list's menus. current: the chosen one's short name. */
type Menu = { current: string; items: ListMenuItem[] };

/** The list as it is, with a change. ticket, customer and held open that instead; page, allStatuses and clearSearch keep open what is, but for a held message, which allStatuses leaves. */
export type InboxLinks = {
  /** Nothing open: "Back to inbox". */
  back: string;
  ticket: (id: string) => string;
  customer: (id: string) => string;
  held: (id: string) => string;
  page: (page: number) => string;
  allStatuses: string;
  clearSearch: string;
};

/** The open ticket, and what its page needs to know besides. */
export type TicketPageData = {
  ticket: OpenTicket;
  /** login: since when its customer has one, or null. */
  panel: Omit<CustomerPanelProps, "login" | "others"> & { login: Date | null; others: CustomerTicket[] };
  /** The assignee menu's staff: a former staff member who still has the ticket is among them, so that it shows who has it. */
  assignees: StaffMember[];
  /** How the ticket came, or null when a staff member made it. */
  came: CameBy | null;
  /** The message that says which address it was written to (#203): the first, when the helpdesk has several support addresses. */
  writtenTo: { messageId: string; address: string } | null;
  /** Whether it can be marked as spam here (#187). */
  maySpam: boolean;
  /** emailsLeft: how many of today's emails to customers are left (#143), of emailLimit (#206). ccs: null when it can't have any (#192). */
  composer: { sample: boolean; emailsLeft: number; emailLimit: number; ccs: { id: string; name: string; suspended: boolean }[] | null };
};

export type InboxPage = {
  /** In the search's place in the box; empty with none. results: what it found, shown in place of the list and its menus (#91). */
  query: string;
  results: SearchResults | null;
  list: List;
  /** Null with a search, which looks in every status. sort: null for Deleted tickets and Held, which have one order. */
  menus: { status: Menu; sort: Menu | null } | null;
  /** Why the list has no rows; null when it has some, and with a search. */
  empty: EmptyInbox | null;
  /** deleted: its address shows a bar with Undo (#92), and otherwise nothing is open. */
  open: TicketPageData | { customer: Customer } | { held: OpenHeldMessage } | { deleted: DeletedTicket } | null;
  /** The main pane's name: what is open there, or that nothing is. */
  label: string;
  links: InboxLinks;
  /** "Reply to a sample ticket", to open over the inbox. */
  sample: SampleToReply | null;
  staff: StaffMember[];
  you: StaffMember;
  /** An assignee's name: none is "Unassigned". */
  names: Names;
  /** Who made a ticket, added a message or made a change: none is ChatNow itself (the sample ticket, #90). */
  authors: Names;
  timezone: string;
};

const NOT_FOUND = { go: "not-found" };

/** The page this address shows, or, as `go`, "not-found" or the link to go to instead. main: opened only for a ticket. */
export async function inboxPage(
  inWorkspace: StaffInWorkspace,
  { id, customerId, heldId, asked = {}, sampleAsked }: InboxAsked,
  { main = getMainDb, now = new Date() }: { main?: () => Promise<MainDb>; now?: Date } = {},
): Promise<{ go: string } | InboxPage> {
  const { db, staff: signedIn, workspace } = inWorkspace;
  // Not everyone may see the Held list (#147); a held message always shows beside it.
  const by = { staffId: signedIn.id, role: signedIn.role };
  const held = asksForHeld(asked) || heldId !== undefined ? await heldList(db, by, asked.page, now) : null;
  const openHeld = heldId === undefined ? null : await openHeldMessage(db, by, heldId, now);
  if (heldId !== undefined && !openHeld) return NOT_FOUND;
  const query = searchText(asked.q ?? "");
  const { sort } = inboxView(asked);
  // It became a ticket, or is gone: the ticket, or the list, shows in its place (owner, 25 Dec 2026).
  const heldView = { status: "held" as const, sort, page: held?.page, q: query };
  if (openHeld?.state === "ticket") return { go: inboxHref(heldView, openHeld.ticketId) };
  if (openHeld?.state === "gone") return { go: inboxHref(heldView) };
  const message = openHeld?.message ?? null;
  // Another workspace's ticket isn't in this database, so it isn't found either.
  const ticket = id === undefined ? null : await getTicket(db, id, now);
  const deleted = id === undefined || ticket ? null : await deletedTicket(db, id, now);
  const customer = customerId === undefined ? null : await getCustomer(db, customerId);
  if ((id !== undefined && !ticket && !deleted) || (customerId !== undefined && !customer)) return NOT_FOUND;

  const staffByName = workspaceStaff(db);
  const nothingAsked = id === undefined && !customer && !message;
  const [staff, list, results, sample, ticketPage] = await Promise.all([
    staffByName,
    held ? { ...held, status: "held" as const, sort } : staffByName.then((all) => inboxList(db, all, asked, now)),
    query ? search(db, query) : null,
    nothingAsked && sampleAsked ? sampleToReply(db, sampleAsked) : null,
    ticket ? ticketPageData(inWorkspace, ticket, staffByName, { main, now }) : null,
  ]);
  const names = staffNames(staff);
  const { links, menus } = linksAndMenus({ status: list.status, sort: list.sort, page: list.page, q: query }, message ? { held: message.id } : customer ? { customer: customer.id } : ticket?.id, may(signedIn, "the held list"));
  return {
    query,
    results,
    list,
    menus: results ? null : menus,
    empty: results ? null : emptyMessage(list),
    open: message ? { held: message } : customer ? { customer } : (ticketPage ?? (deleted && { deleted })),
    label: message ? message.subject : customer ? customerName(customer) : ticket ? ticket.subject : held && !deleted ? "No message open" : "No ticket open",
    links,
    sample,
    staff,
    you: { id: signedIn.id, name: names(signedIn.id) },
    names,
    authors: (staffId) => (staffId === null ? "ChatNow" : names(staffId)),
    timezone: timezoneOf(workspace),
  };
}

const timezoneOf = ({ timezone }: { timezone: string | null }) => timezone || "UTC";

/** view: the list as it is now, with its search. open: what is open beside it. */
function linksAndMenus(view: InboxView & { page: number; q: string }, open: Parameters<typeof inboxHref>[1], seesHeld: boolean): { links: InboxLinks; menus: { status: Menu; sort: Menu | null } } {
  const href = (change: Partial<typeof view>, item = open) => inboxHref({ ...view, ...change }, item);
  /** The list in this status, from its first page. A held message is only ever open beside the Held list. */
  const statusHref = (status: InboxStatus | null) => {
    const leaves = typeof open === "object" && "held" in open && status !== "held";
    return inboxHref({ ...view, status, page: 1 }, leaves ? undefined : open);
  };
  const statuses = [null, ...INBOX_STATUSES, "deleted" as const, ...(seesHeld ? ["held" as const] : [])];
  return {
    links: {
      back: inboxHref(view),
      ticket: (id) => href({}, id),
      customer: (customer) => href({}, { customer }),
      held: (held) => href({}, { held }),
      page: (page) => href({ page }),
      allStatuses: statusHref(null),
      clearSearch: href({ q: "" }),
    },
    // Choosing a status or a sort goes back to the first page.
    menus: {
      status: {
        current: statusName(view.status),
        items: statuses.map((status) => ({
          label: status === null ? "All statuses" : status === "deleted" ? "Deleted tickets" : statusName(status),
          href: statusHref(status),
          chosen: status === view.status,
          apart: status === "deleted",
        })),
      },
      // Deleted tickets and Held have one order, the newest first; the sort chosen stays in the URL (owner, 24 Dec 2026).
      sort:
        view.status === "deleted" || view.status === "held"
          ? null
          : {
              current: INBOX_SORTS[view.sort].name,
              items: (Object.keys(INBOX_SORTS) as InboxSort[]).map((sort) => ({ label: INBOX_SORTS[sort].item, href: href({ sort, page: 1 }), chosen: sort === view.sort })),
            },
    },
  };
}

function emptyMessage(list: List): EmptyInbox | null {
  if (list.total > 0) return null;
  if (list.status === "held") return { title: "Nothing is held.", action: "show all statuses" };
  if (list.status === "deleted") return { title: "No deleted tickets.", action: "show all statuses" };
  if (!list.anyTickets) return { title: "No tickets yet.", text: "When customers get in touch, their requests appear here.", action: "new ticket" };
  if (list.status) return { title: `No ${STATUS_LABELS[list.status]} tickets.`, action: "show all statuses" };
  // Tickets, but none to work on: "All statuses" leaves out Solved (owner, 23 Dec 2026).
  return { title: "Every ticket is solved.", text: "Choose Solved in Status to see them.", action: "new ticket" };
}

/** What the open ticket's page needs, read together. */
async function ticketPageData({ db, staff: you, workspace }: StaffInWorkspace, ticket: OpenTicket, staffByName: Promise<StaffMember[]>, { main, now }: { main: () => Promise<MainDb>; now: Date }): Promise<TicketPageData> {
  const { customer, assigneeId } = ticket;
  const [staff, others, emails, canStay, ask, support, login] = await Promise.all([
    staffByName,
    otherTickets(db, ticket),
    emailsToday(db, now),
    main().then((opened) => canStayAsCc(db, { main: opened, workspace }, ticket, customer)),
    detailsAsk(db, customer.id, timezoneOf(workspace), now),
    supportAddressesOf(db),
    loginSince(db, customer.id),
  ]);
  const first = ticket.thread.find((entry) => entry.kind === "message");
  return {
    ticket,
    panel: {
      ticketId: ticket.id,
      customer: {
        id: customer.id,
        name: customerName(customer),
        email: customer.email,
        phone: customer.phone && fullPhone(customer.phone),
        suspended: customer.suspendedAt !== null,
      },
      login,
      ask,
      keepAsCc: canStay ? { full: ticket.ccs.length >= CCS_MAX, ccs: ticket.ccs.map((cc) => cc.id) } : null,
      others,
    },
    assignees: assigneeId === null || staff.some((s) => s.id === assigneeId) ? staff : [...staff, { id: assigneeId, name: staffNames(staff)(assigneeId) }],
    came: ticket.source === "staff" ? null : CAME[ticket.source],
    writtenTo: support.size > 1 && first?.writtenTo ? { messageId: first.id, address: first.writtenTo } : null,
    maySpam: may(you, "delete tickets") && canBeSpam(ticket, customer),
    composer: {
      sample: isSampleCustomer(customer.email),
      emailsLeft: Math.max(0, emails.limit - emails.used),
      emailLimit: emails.limit,
      ccs: canHaveCcs(ticket, customer) ? ticket.ccs.map((cc) => ({ id: cc.id, name: customerName(cc), suspended: cc.suspended })) : null,
    },
  };
}
