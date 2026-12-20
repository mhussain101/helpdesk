import type { Metadata } from "next";
import { Suspense } from "react";
import { addressDomain } from "@/features/auth/address-availability";
import { signOutAction } from "@/features/auth/actions";
import { requireUser } from "@/features/auth/current-user";

export const metadata: Metadata = { title: "Inbox · Helpdesk" };

export default function InboxPage() {
  return (
    <Suspense fallback={<p className="p-8 text-zinc-500">Loading your inbox…</p>}>
      <Inbox />
    </Suspense>
  );
}

async function Inbox() {
  const user = await requireUser();
  return (
    <div className="flex flex-1 flex-col">
      <header className="flex items-center justify-between border-b border-zinc-200 px-6 py-3 dark:border-zinc-800">
        <div className="flex items-baseline gap-3">
          <span className="font-semibold">{user.workspace?.name ?? "Your workspace"}</span>
          {user.workspace && (
            <span className="text-sm text-zinc-600 dark:text-zinc-400">
              {user.workspace.slug}.{addressDomain()}
            </span>
          )}
        </div>
        <div className="flex items-center gap-4 text-sm">
          <span className="text-zinc-600 dark:text-zinc-400">{user.email}</span>
          <form action={signOutAction}>
            <button type="submit" className="font-medium text-emerald-700 underline">
              Sign out
            </button>
          </form>
        </div>
      </header>
      <main className="flex flex-1 flex-col items-center justify-center gap-2 px-6 py-16 text-center">
        <h1 className="text-2xl font-semibold">Inbox</h1>
        <p className="text-zinc-600 dark:text-zinc-400">No tickets yet. When customers get in touch, their requests will appear here.</p>
      </main>
    </div>
  );
}
