import type { Metadata } from "next";
import { Suspense } from "react";
import { addressDomain } from "@/features/auth/address-availability";
import { signOutAction } from "@/features/auth/actions";
import { linkClass, PageTitle, TextLink } from "@/components/ui";
import { requireWorkspace } from "@/features/workspaces/require-workspace";

export const metadata: Metadata = { title: "Inbox · ChatNow" };

export default function InboxPage() {
  return (
    <Suspense fallback={<p className="p-8 text-muted">Loading your inbox…</p>}>
      <Inbox />
    </Suspense>
  );
}

async function Inbox() {
  // Opening the workspace makes its database if it has none yet (a workspace from before #75).
  const { staff, workspace } = await requireWorkspace();
  return (
    <div className="flex flex-1 flex-col">
      <header className="flex items-center justify-between flex-wrap gap-x-6 gap-y-2 border-b border-card-edge bg-surface px-6 py-3">
        <div className="flex items-baseline gap-3">
          <span className="font-semibold">{workspace.name}</span>
          <span className="text-sm text-muted">
            {workspace.slug}.{addressDomain()}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
          <span className="text-muted break-all">{staff.email}</span>
          <TextLink href="/recent-sign-ins">Your recent sign-ins</TextLink>
          <form action={signOutAction}>
            <button type="submit" className={linkClass}>
              Sign out
            </button>
          </form>
        </div>
      </header>
      <main className="flex flex-1 flex-col items-center justify-center gap-2 px-6 py-16 text-center">
        <PageTitle>Inbox</PageTitle>
        <p className="text-muted">No tickets yet. When customers get in touch, their requests will appear here.</p>
      </main>
    </div>
  );
}
