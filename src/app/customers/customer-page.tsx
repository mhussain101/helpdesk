// A customer's page (#82, #83, #85, docs/DESIGN.md "Customer panel and customer page"), in the main pane of the
// Customers area, or of the inbox when a search there found them (#91).
import Link from "next/link";
import { headers } from "next/headers";
import { AskForDetails } from "@/components/ask-for-details";
import { CustomerDetailsForm, EmailMenu } from "@/components/customer-details";
import { CustomerHeading } from "@/components/customer-suspension";
import { TicketList, TicketTable, type ShownTicket } from "@/components/customer-tickets";
import { Icon } from "@/components/icon";
import { NewTicket } from "@/components/new-ticket";
import { linkClass } from "@/components/ui";
import { loginLine, loginSince } from "@/features/customer-logins/customer-logins";
import { customerForm, customerName, customerSince, customerTime, type Customer } from "@/features/customers/customers";
import { isSampleCustomer } from "@/features/customers/sample-customer";
import { detailsAsk } from "@/features/details-request/details-request";
import { customerTickets } from "@/features/tickets/customer-tickets";
import type { StaffMember } from "@/features/tickets/staff";
import { ticketTime } from "@/features/tickets/ticket-times";
import type { requireWorkspace } from "@/features/workspaces/require-workspace";
import { may } from "@/features/workspaces/permissions";
import { countryFromHeaders, phoneCountries } from "@/lib/phone";

/**
 * "Customer since 21 Dec", their name (or email) as the h1 with the email's menu under it, and whether they are suspended (#185); then the details form with
 * Created and Updated; then their tickets, under the form, or beside it once the pane has room for both.
 */
export async function CustomerPage({
  customer,
  inWorkspace: { db, staff: you, workspace },
  staff,
  back,
}: {
  customer: Customer;
  inWorkspace: Awaited<ReturnType<typeof requireWorkspace>>;
  /** The workspace's staff, for New ticket's Assignee. */
  staff: StaffMember[];
  /** Under 1024 px, the way back to the list this page was opened from. */
  back: { label: string; href: string };
}) {
  const timezone = workspace.timezone || "UTC";
  const tickets: ShownTicket[] = (await customerTickets(db, customer.id)).map(({ updatedAt, ...ticket }) => ({
    ...ticket,
    updated: { text: ticketTime(updatedAt, timezone), iso: updatedAt.toISOString() },
  }));
  const ask = await detailsAsk(db, customer.id, timezone);
  const login = await loginSince(db, customer.id);
  // The visitor's country is chosen for the phone when none is saved.
  const country = countryFromHeaders(await headers());
  return (
    <div className="flex flex-1 flex-col gap-6 overflow-y-auto px-4 py-4 md:px-6 md:py-5">
      <p className="text-sm lg:hidden">
        <Link href={back.href} className={`inline-flex min-h-11 items-center gap-1 ${linkClass}`}>
          <Icon path="M15 6l-6 6 6 6" className="size-4.5" />
          {back.label}
        </Link>
      </p>
      <CustomerHeading
        key={customer.id}
        id={customer.id}
        name={customerName(customer)}
        suspended={customer.suspendedAt !== null}
        maySuspend={may(you, "delete tickets") && !isSampleCustomer(customer.email)}
        since={<time dateTime={customer.createdAt.toISOString()}>{customerSince(customer.createdAt, timezone)}</time>}
      >
        <EmailMenu email={customer.email} />
      </CustomerHeading>
      <div className="@container">
        <div className="flex flex-col gap-8 @min-[1064px]:flex-row @min-[1064px]:items-start @min-[1064px]:gap-6">
          <section aria-labelledby="customer-details" className="flex flex-col gap-4 @min-[1064px]:w-md @min-[1064px]:shrink-0">
            <h2 id="customer-details" className="text-lg leading-tight font-semibold text-ink">
              Details
            </h2>
            <CustomerDetailsForm
              key={customer.id}
              id={customer.id}
              values={customerForm(customer, country)}
              countries={phoneCountries()}
              underPhone={ask && <AskForDetails customerId={customer.id} ask={ask} beside />}
              login={loginLine(login, timezone)}
              loginOf={login && customerName(customer)}
              maySignOut={may(you, "delete tickets")}
            />
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-[13px] text-muted">
              <dt>Created</dt>
              <dd>
                <time dateTime={customer.createdAt.toISOString()}>{customerTime(customer.createdAt, timezone)}</time>
              </dd>
              <dt>Updated</dt>
              <dd>
                <time dateTime={customer.updatedAt.toISOString()}>{customerTime(customer.updatedAt, timezone)}</time>
              </dd>
            </dl>
          </section>
          <section aria-labelledby="customer-tickets" className="flex min-w-0 flex-1 flex-col gap-3">
            <div className="flex min-h-9 items-center justify-between gap-3">
              <h2 id="customer-tickets" className="text-lg leading-tight font-semibold text-ink">
                Tickets
              </h2>
              <NewTicket key={customer.id} staff={staff} you={staff.find((s) => s.id === you.id)!} customer={{ id: customer.id, name: customerName(customer), email: customer.email }} />
            </div>
            {tickets.length === 0 ? (
              <p className="rounded-xl border border-line px-4 py-6 text-center text-[15px] text-muted">No tickets yet</p>
            ) : (
              <>
                {/* One of the two is on screen: the table once its four columns fit, else (a phone) the list. */}
                <div className="hidden @min-[600px]:block">
                  <TicketTable tickets={tickets} labelledBy="customer-tickets" />
                </div>
                <div className="border-t border-line @min-[600px]:hidden">
                  <TicketList tickets={tickets} />
                </div>
              </>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
