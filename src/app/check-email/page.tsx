import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { signOutAction } from "@/features/auth/actions";
import { holdingPageForRequest } from "@/features/auth/current-user";

export const metadata: Metadata = { title: "Check your email · Helpdesk" };

export default function CheckEmailPage({ searchParams }: { searchParams: Promise<{ email?: string }> }) {
  return (
    <Suspense fallback={null}>
      <CheckEmail searchParams={searchParams} />
    </Suspense>
  );
}

async function CheckEmail({ searchParams }: { searchParams: Promise<{ email?: string }> }) {
  const { email } = await searchParams;
  const view = await holdingPageForRequest(email);
  if ("redirect" in view) redirect(view.redirect);
  return (
    <main className="flex flex-1 items-center justify-center px-4 py-16">
      <div className="w-full max-w-sm">
        <h1 className="mb-4 text-2xl font-semibold">Check your email</h1>
        <p className="mb-2">We sent a link to</p>
        <p className="mb-4 font-medium break-all">{view.email}</p>
        <p className="mb-6 text-zinc-600 dark:text-zinc-400">The link works for 24 hours.</p>
        {view.action === "sign-out" ? (
          <form action={signOutAction}>
            <button type="submit" className="font-medium text-emerald-700 underline">
              Sign out
            </button>
          </form>
        ) : (
          <Link href={view.signInHref} className="font-medium text-emerald-700 underline">
            Sign in to continue
          </Link>
        )}
      </div>
    </main>
  );
}
