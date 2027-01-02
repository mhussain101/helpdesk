import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Icon, plusIcon } from "@/components/icon";
import { CustomerTime } from "@/components/customer-time";
import { PublicPage } from "@/components/public-page";
import { RequestFilters } from "@/components/request-filters";
import { RequestStatusBadge } from "@/components/ticket-marks";
import { ButtonLink, Card } from "@/components/ui";
import { requireCustomer, type CustomerTimezones } from "@/features/portal/require-customer";
import { myRequests, type RequestRow } from "@/features/portal/requests";
import { AT_A_TIME, nothingIn, requestsFoundLine, requestsHref, requestsView } from "@/features/portal/requests-view";
import { publicWorkspace } from "@/features/workspaces/public-workspace";
import { RequestSent } from "./request-sent";

type Search = Promise<Record<string, string | string[] | undefined>>;

const TITLE = "My requests";

export async function generateMetadata(): Promise<Metadata> {
  const found = await publicWorkspace();
  return found ? { title: `${TITLE} · ${found.workspace.name}`, description: null } : {};
}

// A signed-in customer's own requests (#518), with a search and a status menu (#520, docs/DESIGN.md "The portal"). The search, the status and how
// many show are in the address, so that Back keeps them. sent=1: they come from New request, and theirs has no page to open (#522).
export default function MyRequestsPage({ searchParams }: { searchParams: Search }) {
  return (
    <Suspense fallback={null}>
      <MyRequests searchParams={searchParams} />
    </Suspense>
  );
}

async function MyRequests({ searchParams }: { searchParams: Search }) {
  const { workspace, timezones, ...reader } = await requireCustomer();
  const params = await searchParams;
  // One given twice counts as not given.
  const one = (name: string) => (typeof params[name] === "string" ? params[name] : undefined);
  const view = requestsView({ q: one("q"), status: one("status"), show: one("show") });
  const { requests, showMore } = await myRequests(reader, view);
  return (
    <PublicPage title={TITLE} business={workspace.name}>
      {one("sent") === "1" && <RequestSent />}
      <ButtonLink href="/portal/new" look="primary" className="mt-6 w-full max-w-115 gap-2 md:mt-7">
        <Icon path={plusIcon} className="size-4.5" />
        New request
      </ButtonLink>
      <RequestFilters view={view} />
      {/* Always on the page, empty with no search, so that each new count is read out. */}
      <p role="status" className="sr-only">
        {view.q && requestsFoundLine(requests.length, showMore !== null)}
      </p>
      {requests.length === 0 ? (
        <Card className="mt-5 flex flex-col items-center gap-4">
          <p className="max-w-full text-center [overflow-wrap:anywhere]">{nothingIn(view)}</p>
          {view.q && (
            <ButtonLink href={requestsHref({ ...view, q: "", show: AT_A_TIME })} scroll={false} look="outline" size="field">
              Clear search
            </ButtonLink>
          )}
        </Card>
      ) : (
        <ul
          aria-label={TITLE}
          className="mt-5 w-full max-w-115 divide-y divide-line overflow-hidden rounded-card-phone border border-card-edge bg-surface shadow-(--card-shadow) md:rounded-card"
        >
          {requests.map((request) => (
            <Row key={request.number} request={request} timezones={timezones} />
          ))}
        </ul>
      )}
      {showMore && (
        <ButtonLink href={requestsHref({ ...view, show: showMore })} replace scroll={false} look="outline" size="field" className="mt-5">
          Show more
        </ButtonLink>
      )}
    </PublicPage>
  );
}

function Row({ request: { number, subject, status, lastUpdate }, timezones }: { request: RequestRow; timezones: CustomerTimezones }) {
  return (
    <li>
      <Link
        href={`/portal/${number}`}
        className="flex flex-col gap-1.5 px-5 py-3.5 hover:bg-selected-row focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent-text"
      >
        <span className="line-clamp-2 font-semibold text-ink [overflow-wrap:anywhere]">{subject}</span>
        <span className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
          <span className="text-[13px] text-muted">
            #{number} · <CustomerTime at={lastUpdate} timezones={timezones} />
          </span>
          <RequestStatusBadge status={status} />
        </span>
      </Link>
    </li>
  );
}
