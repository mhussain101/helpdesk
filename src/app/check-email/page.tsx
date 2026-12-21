import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { signOutAction } from "@/features/auth/actions";
import { changeEmailOfferForRequest, holdingPageForRequest, resendStatusForRequest } from "@/features/auth/current-user";
import { ResendButton } from "./resend-button";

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
  // Offered only to the person the email is for: signed in, or in the browser that signed up.
  const resend = view.action === "sign-out" ? await resendStatusForRequest() : null;
  const change = view.action === "sign-out" ? await changeEmailOfferForRequest() : null;
  return (
    <main className="flex flex-1 items-center justify-center px-4 py-16">
      <div className="w-full max-w-sm">
        <h1 className="mb-4 text-2xl font-semibold">Check your email</h1>
        <p className="mb-2">We sent a link to</p>
        <p className="mb-4 font-medium break-all">{view.email}</p>
        <p className="mb-6 text-zinc-600 dark:text-zinc-400">The link works for 24 hours.</p>
        {resend && (
          <ResendButton
            initial={resend.state === "wait" ? { state: "wait", until: resend.until.toISOString() } : { state: resend.state }}
          />
        )}
        {change?.state === "offered" && (
          <Link
            href="/change-email"
            className="mb-6 inline-block rounded-md border border-zinc-300 px-4 py-2 font-medium hover:bg-zinc-50 dark:border-zinc-700 dark:hover:bg-zinc-900"
          >
            Change email address
          </Link>
        )}
        {change?.state === "used-up" && (
          <p className="mb-6 text-zinc-600 dark:text-zinc-400">
            You&apos;ve changed the address 3 times. To use another address, sign up again.
          </p>
        )}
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
