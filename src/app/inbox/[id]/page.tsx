import type { Metadata } from "next";
import { Suspense } from "react";
import { InboxScreen } from "../inbox-screen";

export const metadata: Metadata = { title: "Inbox · ChatNow" };

type Params = Promise<{ id: string }>;

// An open ticket (#84), beside the inbox. An ID this workspace hasn't got shows the not-found page.
export default function TicketPage({ params }: { params: Params }) {
  return (
    <Suspense fallback={<p className="p-8 text-muted">Loading this ticket…</p>}>
      <Ticket params={params} />
    </Suspense>
  );
}

async function Ticket({ params }: { params: Params }) {
  const { id } = await params;
  return <InboxScreen id={id} />;
}
