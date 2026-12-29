import type { Metadata } from "next";
import { Suspense } from "react";
import { InboxScreen, inboxSearch, type SearchParams } from "../../inbox-screen";

export const metadata: Metadata = { title: "Inbox · ChatNow" };

type Params = Promise<{ id: string }>;

// An open held message (#147), beside the Held list. One that became a ticket since opens the ticket, and one that is
// gone the list; anyone who may not see the list gets the not-found page.
export default function HeldMessagePage({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  return (
    <Suspense fallback={<p className="p-8 text-muted">Loading this message…</p>}>
      <HeldMessage params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function HeldMessage({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  const [{ id }, asked] = await Promise.all([params, searchParams]);
  return <InboxScreen heldId={id} asked={inboxSearch(asked)} />;
}
