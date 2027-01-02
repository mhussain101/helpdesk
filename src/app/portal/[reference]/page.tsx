import type { Metadata } from "next";
import { cache, Suspense } from "react";
import { LeftOutLine, RequestFiles } from "@/components/file-chip";
import { MessageBody } from "@/components/message-body";
import { PublicPage } from "@/components/public-page";
import { CcTag, RequestStatusBadge } from "@/components/ticket-marks";
import { ButtonLink, Card } from "@/components/ui";
import { senderNameOf } from "@/features/customer-email/sender";
import { requireCustomer } from "@/features/portal/require-customer";
import { openRequest, type RequestMessage } from "@/features/portal/requests";
import { ticketTime } from "@/features/tickets/ticket-times";
import { RequestSent } from "../request-sent";
import { CopiedIn } from "./copied-in";
import { MarkAsSolved, SolvedLine } from "./mark-as-solved";
import { ReplyForm } from "./reply-form";

type Params = Promise<{ reference: string }>;
type Search = Promise<{ sent?: string | string[] }>;

const NOT_FOUND = "We can't find that request";

/** Read once, for the tab's title and the page alike. */
const requestHere = cache(async (reference: string) => {
  const { workspace, timezone, ...reader } = await requireCustomer();
  return { workspace, timezone, request: await openRequest(reader, reference) };
});

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { workspace, request } = await requestHere((await params).reference);
  return { title: `${request ? request.subject : NOT_FOUND} · ${workspace.name}`, description: null };
}

// One of the signed-in customer's requests, at its reference (#518, docs/DESIGN.md "The portal"). One that isn't theirs, was deleted or never was
// gets the same page, whichever it is. sent=1: they have just sent it from New request (#522).
export default function RequestPage({ params, searchParams }: { params: Params; searchParams: Search }) {
  return (
    <Suspense fallback={null}>
      <Request params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Request({ params, searchParams }: { params: Params; searchParams: Search }) {
  const { workspace, timezone, request } = await requestHere((await params).reference);
  if (!request) return <NotFound business={workspace.name} />;
  const { number, subject, status, solvedByYou, copiedIn, messages } = request;
  return (
    <PublicPage title={subject} longTitle business={workspace.name} back={{ href: "/portal", label: "My requests" }}>
      <p className="mt-3 flex items-center justify-center gap-2.5 text-sm text-muted">
        #{number}
        <RequestStatusBadge status={status} />
      </p>
      <CopiedIn key={`copied-${number}`} reference={number} copiedIn={copiedIn} senderName={senderNameOf(workspace)} />
      {(await searchParams).sent === "1" && <RequestSent reference={number} />}
      {status === "solved" && <SolvedLine byYou={solvedByYou} />}
      <ol aria-label="Messages" className="mt-6 flex w-full max-w-115 flex-col gap-3">
        {messages.map((message) => (
          <Message key={message.id} message={message} timezone={timezone} />
        ))}
      </ol>
      <ReplyForm key={number} reference={number} />
      <MarkAsSolved key={`solve-${number}`} reference={number} solved={status === "solved"} />
    </PublicPage>
  );
}

function Message({ message: { by, name, body, at, files, leftOut }, timezone }: { message: RequestMessage; timezone: string }) {
  return (
    <li className={`flex flex-col gap-1.5 rounded-[14px] border border-line px-4 py-3 ${by === "you" ? "bg-message-fill" : "bg-surface"}`}>
      <p className="flex flex-wrap items-baseline gap-x-2">
        <span className="min-w-0 text-[15px] font-semibold text-ink [overflow-wrap:anywhere]">{name}</span>
        {by === "cc" && <CcTag />}
        <time dateTime={at.toISOString()} className="text-[13px] text-muted">
          {ticketTime(at, timezone)}
        </time>
      </p>
      <MessageBody text={body} size="page" />
      <RequestFiles files={files} />
      <LeftOutLine leftOut={leftOut} audience="customer" />
    </li>
  );
}

function NotFound({ business }: { business: string }) {
  return (
    <PublicPage title={NOT_FOUND} business={business}>
      <Card className="mt-6 md:mt-7">
        <p>It may have been sent from another email address. Requests you were only copied in on aren&apos;t shown here: you&apos;ll still get the replies by email.</p>
        <ButtonLink href="/portal" look="primary" className="mt-5 w-full">
          My requests
        </ButtonLink>
      </Card>
    </PublicPage>
  );
}
