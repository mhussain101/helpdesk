// The inbox's list (#89, WS-01, baseline §1d): a page of the workspace's tickets, filtered and sorted as inbox-view.ts reads the address.
import { and, asc, count, desc, eq, gt, isNull, notInArray, sql } from "drizzle-orm";
import { customer, ticket, TICKET_PRIORITIES, TICKET_STATUSES } from "@/db/workspace-schema";
import type { WorkspaceDb } from "@/db/workspaces";
import { goneAt, goneIfDeletedBy } from "./deleted-days";
import { askedPage, inboxView, type InboxSort, type TicketsView } from "./inbox-view";
import type { TicketPriority, TicketStatus } from "./labels";
import type { StaffMember } from "./staff";
import { deletedAsSpam } from "./ticket-change";

export type InboxRow = {
  id: string;
  number: number;
  subject: string;
  status: TicketStatus;
  priority: TicketPriority;
  assigneeId: string | null;
  updatedAt: Date;
  customer: { name: string | null; email: string };
};

/** A page of the inbox, as the list pane shows it. */
export type InboxList = TicketsView & {
  /** goneAt: when a deleted ticket is deleted for good; null for one that isn't deleted. spam: "Mark as spam" deleted it (#187). */
  rows: (InboxRow & { goneAt: Date | null; spam: boolean })[];
  page: number;
  /** "1–50 of 64": the first and last row's place on this page, and how many the status has. 0 when there are none. */
  from: number;
  to: number;
  total: number;
  /** The page Previous and Next go to, or null when there's none. */
  previous: number | null;
  next: number | null;
  /** False only when the workspace has no tickets at all, in any status, leaving out deleted ones. */
  anyTickets: boolean;
};

const INBOX_PAGE_SIZE = 50;

/** A column's values in a fixed order: 0 for the first of `values`, and so on. */
const placeIn = (column: typeof ticket.status | typeof ticket.priority, values: readonly string[]) =>
  sql`case ${column} ${sql.join(values.map((value, i) => sql`when ${value} then ${i}`), sql` `)} end`;

/** Each sort's one direction (WS-01). The ticket number, newest first, breaks every tie (owner, 23 Dec 2026). */
function inboxOrder(sort: InboxSort, staff: StaffMember[]) {
  switch (sort) {
    case "updated":
      return desc(ticket.updatedAt);
    case "priority":
      return desc(placeIn(ticket.priority, TICKET_PRIORITIES));
    case "requester":
      // As the Customers list: ignoring case, the email standing in for a missing name.
      return asc(sql`lower(coalesce(${customer.name}, ${customer.email}))`);
    case "status":
      return asc(placeIn(ticket.status, TICKET_STATUSES));
    case "assignee": {
      // An order by the name shown (staffName), which comes with the question: Unassigned, then each
      // staff member A to Z, then anyone no longer on the staff.
      const places = staff.map((member, i) => sql`when ${ticket.assigneeId} = ${member.id} then ${i + 1}`);
      return asc(sql`case when ${ticket.assigneeId} is null then 0 ${sql.join(places, sql` `)} else ${staff.length + 1} end`);
    }
    case "number":
      return desc(ticket.number);
  }
}

/**
 * A page of the inbox, 50 to a page (#89, baseline §1d). `asked` is the URL's status, sort and page: "All statuses"
 * leaves out Solved (and Closed), a status shows only its own, and each sort has one direction. A status or sort the
 * inbox hasn't got is the default; a page past the end shows the last one, and anything that isn't a page number the
 * first, as the Customers list does. Deleted tickets (#92) show only when asked for and until their 30 days are up, the
 * last deleted first whatever the sort (owner, 24 Dec 2026), which is kept for the other lists. `staff`: the
 * workspace's, by name, for the assignee sort.
 */
export async function inboxList(
  db: WorkspaceDb,
  staff: StaffMember[],
  asked: { status?: string; sort?: string; page?: string } = {},
  now = new Date(),
): Promise<InboxList> {
  const view = inboxView(asked);
  const kept = isNull(ticket.deletedAt);
  const shown =
    view.status === "deleted"
      ? gt(ticket.deletedAt, goneIfDeletedBy(now))
      : and(kept, view.status ? eq(ticket.status, view.status) : notInArray(ticket.status, ["solved", "closed"]));
  const [{ total }] = await db.select({ total: count() }).from(ticket).where(shown);
  const pages = Math.max(1, Math.ceil(total / INBOX_PAGE_SIZE));
  const current = Math.min(askedPage(asked.page), pages);
  const found = await db
    .select({
      id: ticket.id,
      number: ticket.number,
      subject: ticket.subject,
      status: ticket.status,
      priority: ticket.priority,
      assigneeId: ticket.assigneeId,
      updatedAt: ticket.updatedAt,
      deletedAt: ticket.deletedAt,
      spam: view.status === "deleted" ? deletedAsSpam : sql<boolean>`false`,
      customer: { name: customer.name, email: customer.email },
    })
    .from(ticket)
    .innerJoin(customer, eq(ticket.customerId, customer.id))
    .where(shown)
    .orderBy(view.status === "deleted" ? desc(ticket.deletedAt) : inboxOrder(view.sort, staff), desc(ticket.number))
    .limit(INBOX_PAGE_SIZE)
    .offset((current - 1) * INBOX_PAGE_SIZE);
  const rows = found.map(({ deletedAt, ...row }) => ({ ...row, goneAt: deletedAt && goneAt(deletedAt) }));
  const from = total === 0 ? 0 : (current - 1) * INBOX_PAGE_SIZE + 1;
  return {
    ...view,
    rows,
    page: current,
    from,
    to: total === 0 ? 0 : from + rows.length - 1,
    total,
    previous: current > 1 ? current - 1 : null,
    next: current < pages ? current + 1 : null,
    anyTickets: (view.status !== "deleted" && total > 0) || (await db.select({ id: ticket.id }).from(ticket).where(kept).limit(1)).length > 0,
  };
}
