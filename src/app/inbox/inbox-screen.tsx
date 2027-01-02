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
// It only draws: what shows, and where every link goes, is decided in src/features/tickets/inbox-page.ts (#311).
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { AppFrame, Pane } from "@/components/app-frame";
import { CustomerPanel, type CustomerPanelProps } from "@/components/customer-panel";
import { DeletedBar } from "@/components/deleted-ticket";
import { EmptyState } from "@/components/empty-state";
import { HeldListFocus } from "@/components/held-message";
import { HeldRows, TicketRows } from "@/components/inbox-list";
import { ListMenu } from "@/components/list-menu";
import { NewTicket } from "@/components/new-ticket";
import { BackToInbox, HeldMessagePage, Message, TicketPage } from "@/components/open-ticket";
import { SampleReply } from "@/components/sample-reply";
import { SearchBox } from "@/components/search-box";
import { SearchAnnouncement, SearchResults } from "@/components/search-results";
import { ButtonLink, pageTitleClass } from "@/components/ui";
import { UnsentMessage } from "@/components/unsent-message";
import { frameAccount } from "@/features/app-frame/frame-account";
import { loginLine } from "@/features/customer-logins/customer-logins";
import { inboxPage, type InboxAsked } from "@/features/tickets/inbox-page";
import type { InboxSearch } from "@/features/tickets/inbox-view";
import { SAMPLE_SHEET_COOKIE } from "@/features/tickets/sample-sheet";
import { ticketTime } from "@/features/tickets/ticket-times";
import { requireWorkspace } from "@/features/workspaces/require-workspace";
import { CustomerPage } from "../customers/customer-page";

/** A page's query string, as Next gives it. */
export type SearchParams = Promise<Record<string, string | string[] | undefined>>;

/** The list's status, sort, page and search as the URL writes them; one given twice counts as not given. */
export function inboxSearch(params: Awaited<SearchParams>): InboxSearch {
  const one = (value: string | string[] | undefined) => (typeof value === "string" ? value : undefined);
  return { status: one(params.status), sort: one(params.sort), page: one(params.page), q: one(params.q) };
}

/** id: the open ticket, if any; or customerId: the open customer; or heldId: the open held message. asked: the list's status, sort, page and search, from the URL. */
export async function InboxScreen({ id, customerId, heldId, asked = {} }: Omit<InboxAsked, "sampleAsked">) {
  // Opening the workspace makes its database if it has none yet (a workspace from before #75).
  const inWorkspace = await requireWorkspace(id);
  // Straight after onboarding a cookie names the sample ticket to reply to (#90); the sheet takes it as it opens.
  const sampleAsked = (await cookies()).get(SAMPLE_SHEET_COOKIE)?.value;
  const [page, { account, details }] = await Promise.all([inboxPage(inWorkspace, { id, customerId, heldId, asked, sampleAsked }), frameAccount(inWorkspace)]);
  if ("go" in page) {
    if (page.go === "not-found") notFound();
    redirect(page.go);
  }

  const { query, results, list, menus, empty, open, label, links, sample, staff, you, names, authors, timezone } = page;
  const ticket = open && "ticket" in open ? open : null;
  const customer = open && "customer" in open ? open.customer : null;
  const held = open && "held" in open ? open.held : null;
  const deleted = open && "deleted" in open ? open.deleted : null;
  const shownTime = (at: Date) => ({ text: ticketTime(at, timezone), iso: at.toISOString() });
  const panel: CustomerPanelProps | null = ticket && {
    ...ticket.panel,
    login: loginLine(ticket.panel.login, timezone),
    others: ticket.panel.others.map(({ updatedAt, ...other }) => ({ ...other, updated: shownTime(updatedAt) })),
  };
  const backToInbox = <BackToInbox href={links.back} />;
  const newTicket = <NewTicket staff={staff} you={you} />;
  const showAllStatuses = (
    <ButtonLink href={links.allStatuses} look="outline" size="small">
      Show all statuses
    </ButtonLink>
  );
  const emptyList = empty && (
    <EmptyState title={empty.title} action={empty.action === "new ticket" ? newTicket : showAllStatuses}>
      {empty.text}
    </EmptyState>
  );
  // With nothing open, or only a deleted ticket's bar, "Inbox" is the screen's h1; beside an open one it is the pane's h2.
  const beside = ticket || customer || held;

  return (
    <AppFrame current="inbox" account={account} details={details}>
      <Pane kind="list" label="Inbox" itemOpen={open !== null}>
        <div className="flex flex-col gap-3 border-b border-line px-4 py-4">
          <div className="flex min-h-9 items-center justify-between gap-3">
            {beside ? <h2 className="text-lg leading-tight font-semibold text-ink">Inbox</h2> : <h1 className={pageTitleClass}>Inbox</h1>}
            {newTicket}
          </div>
          <SearchBox value={query} />
          <SearchAnnouncement results={results} />
          {menus && (
            <div className="flex gap-2">
              <ListMenu label="Status" {...menus.status} />
              {menus.sort && <ListMenu label="Sort" align="right" {...menus.sort} />}
            </div>
          )}
        </div>
        {results ? (
          <SearchResults
            query={query}
            results={results}
            under={beside ? 2 : 1}
            open={customer?.id ?? ticket?.ticket.id}
            ticketHref={links.ticket}
            customerHref={links.customer}
            clearHref={links.clearSearch}
            names={names}
            timezone={timezone}
          />
        ) : list.status === "held" ? (
          <HeldListFocus ids={list.rows.map((row) => row.id)}>
            {emptyList ?? <HeldRows list={list} selected={held?.id} asked={asked} links={links} timezone={timezone} />}
          </HeldListFocus>
        ) : (
          (emptyList ?? <TicketRows list={list} selected={ticket?.ticket.id} links={links} names={names} timezone={timezone} />)
        )}
      </Pane>
      <Pane kind="main" label={label} itemOpen={open !== null}>
        {deleted && (
          // Under 1024 px the list, with its h1, is hidden.
          <div className="px-4 pt-4 md:px-6 md:pt-5 lg:hidden">
            <h1 className="sr-only">No ticket open</h1>
            {backToInbox}
          </div>
        )}
        <DeletedBar id={id} deleted={deleted && { ...deleted, goneAt: shownTime(deleted.goneAt) }} />
        {/* It stays as a deleted ticket goes and comes back with Undo (#389). */}
        <UnsentMessage key={`${you.id} ${id}`}>
          {held ? (
            <HeldMessagePage message={held} place={{ sort: asked.sort, page: asked.page, q: asked.q, open: true }} authors={authors} timezone={timezone} back={backToInbox} />
          ) : customer ? (
            <CustomerPage customer={customer} inWorkspace={inWorkspace} staff={staff} back={{ label: "Back to inbox", href: links.back }} />
          ) : ticket && panel ? (
            <TicketPage open={ticket} panel={panel} names={names} authors={authors} timezone={timezone} back={backToInbox} ticketHref={links.ticket} />
          ) : (
            <EmptyState title={`${label}.`}>Choose one from the list.</EmptyState>
          )}
        </UnsentMessage>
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
