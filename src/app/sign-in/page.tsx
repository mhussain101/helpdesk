import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { getMainDb } from "@/db/client";
import { addressDomain } from "@/features/auth/address-availability";
import { ticketAsked } from "@/features/auth/after-sign-in";
import { currentSite, helpdeskExists } from "@/features/tenancy/current-site";
import { deployment } from "@/features/tenancy/site";
import { SignInForm } from "./sign-in-form";
import { SubdomainForm } from "./subdomain-form";

export const metadata: Metadata = { title: "Sign in · ChatNow" };

type Search = Promise<{ verified?: string; email?: string; error?: string; moved?: string; ticket?: string }>;

export default function SignInPage({ searchParams }: { searchParams: Search }) {
  return (
    <Suspense fallback={null}>
      <SignIn searchParams={searchParams} />
    </Suspense>
  );
}

// On the root site, "Sign in" asks for the subdomain first; at a subdomain it is that workspace's sign-in (#78).
async function SignIn({ searchParams }: { searchParams: Search }) {
  // Which site depends on the request: render it per request, never at build time.
  await connection();
  const { verified, email, error, moved, ticket: asked } = await searchParams;
  // The ticket whose link was opened while signed out (#154): signing in leads on to it.
  const ticket = ticketAsked(asked);
  const notice =
    verified === "1"
      ? "Email address verified"
      : error === "invalid-link"
        ? "That link has expired or is no longer valid."
        : undefined;
  const problem =
    error === "not-set-up" ? "We couldn't set up your helpdesk just now. Open the link in your email again in a few minutes." : undefined;
  const site = await currentSite();
  if (site.kind === "root") return <SubdomainForm domain={addressDomain()} email={email ?? ""} ticket={ticket} notice={notice} problem={problem} />;
  if (!(await helpdeskExists(await getMainDb(), site.subdomain))) redirect("/no-helpdesk");
  // Straight after a change of subdomain (#152), which signed everyone out.
  const movedNotice = moved === "1" ? `Your subdomain is now ${site.subdomain}. Sign in to carry on.` : undefined;
  return <SignInForm email={email ?? ""} ticket={ticket} notice={movedNotice ?? notice} problem={problem} preview={deployment().preview} />;
}
