import type { Metadata } from "next";
import { Suspense } from "react";
import { getDb } from "@/db/client";
import { recentSignIns, signInTime } from "@/features/auth/sign-in-audit";
import { requireWorkspace } from "@/features/workspaces/require-workspace";
import { PageTitle, TextLink } from "@/components/ui";

export const metadata: Metadata = { title: "Your recent sign-ins · ChatNow" };

// Your recent sign-ins (#43, D8, D9): the signed-in person's own last 10 sign-ins, failed sign-ins and sign-outs.
export default function RecentSignInsPage() {
  return (
    <Suspense fallback={<p className="p-8 text-muted">Loading your recent sign-ins…</p>}>
      <RecentSignIns />
    </Suspense>
  );
}

async function RecentSignIns() {
  const { staff, workspace } = await requireWorkspace();
  const events = await recentSignIns(await getDb(), staff.id);
  // Workspaces from before sign-up asked for a timezone (#8) have none.
  const timezone = workspace.timezone || "UTC";
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-6 px-4 py-8 md:px-6 md:py-12">
      <p className="text-sm">
        <TextLink href="/inbox">Back to inbox</TextLink>
      </p>
      <div className="flex flex-col gap-2">
        <PageTitle>Your recent sign-ins</PageTitle>
        <p className="text-muted">
          Your last 10 sign-ins, failed sign-ins and sign-outs, newest first. Times are in {timezone}.
        </p>
      </div>
      {events.length === 0 ? (
        <p className="text-muted">Nothing yet.</p>
      ) : (
        <ol className="divide-y divide-field-border rounded-card-phone border border-field-border bg-surface md:rounded-card">
          {events.map((event, i) => (
            <li key={i} className="flex flex-col gap-1 px-5 py-4">
              <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                <span className="font-semibold text-ink">{event.event}</span>
                <time dateTime={event.at.toISOString()} className="text-sm text-muted">
                  {signInTime(event.at, timezone)}
                </time>
              </div>
              <p className="text-sm text-muted [overflow-wrap:anywhere]">
                {event.ipAddress ?? "Unknown IP address"} · {event.browser}
              </p>
            </li>
          ))}
        </ol>
      )}
    </main>
  );
}
