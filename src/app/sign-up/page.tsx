import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { currentSite } from "@/features/tenancy/current-site";
import { deployment } from "@/features/tenancy/site";
import { Logo } from "@/components/logo";
import { PageBanner, PageTitle, TextLink } from "@/components/ui";
import { addressDomain } from "@/features/auth/address-availability";
import { demoNoticeOn } from "@/features/auth/demo-notice";
import { timezoneList } from "@/features/auth/timezone";
import { suggestedRegion } from "@/lib/regions";
import { SignUpForm } from "./sign-up-form";

export const metadata: Metadata = { title: "Sign up · ChatNow" };

export default function SignUpPage() {
  return (
    <Suspense fallback={null}>
      <SignUp />
    </Suspense>
  );
}

async function SignUp() {
  // Sign-up belongs to the root site (#78): its pending-verification cookie must be there for the emailed link,
  // which opens on the root site, to sign this browser in. A preview is all one address, so it can stay.
  const site = await currentSite();
  const here = deployment();
  if (site.kind === "workspace" && !here.preview) redirect(`${new URL(here.rootUrl).origin}/sign-up`);
  // Vercel's guess at the visitor's timezone from their internet address; absent locally.
  const requestHeaders = await headers();
  const addressTimezone = requestHeaders.get("x-vercel-ip-timezone");
  // And at their country (#213). Unknown suggests no region: the person chooses.
  const region = suggestedRegion(requestHeaders.get("x-vercel-ip-country"));
  // Read per request (after headers()), so turning DEMO_NOTICE off in Vercel needs no new build.
  return (
    <>
      {demoNoticeOn() && <PageBanner>Demo environment, do not enter real customer data</PageBanner>}
      {/*
        A split page (docs/DESIGN.md, Layout). In the page's order for a phone: the logo and "Sign in" row, the
        title, the panel as a card, the form. From 768 px a grid moves the panel into a 480 px column on the left.
      */}
      <div className="flex flex-1 flex-col px-5 py-4 md:grid md:grid-cols-[480px_minmax(0,1fr)] md:grid-rows-[auto_auto_1fr] md:p-0">
        <div className="mb-6 flex items-center justify-between gap-3 md:col-start-2 md:mb-7 md:justify-end md:px-12 md:pt-8">
          <div className="md:hidden">
            <Logo />
          </div>
          <p className="text-sm text-muted">
            Already with us? <TextLink href="/sign-in">Sign in</TextLink>
          </p>
        </div>
        <PageTitle className="mb-5 text-center md:col-start-2 md:mb-7 md:px-12">{"Let's set up your helpdesk"}</PageTitle>
        <Panel />
        <div className="flex justify-center md:col-start-2 md:px-12 md:pb-12">
          <SignUpForm domain={addressDomain()} timezones={timezoneList()} addressTimezone={addressTimezone} suggestedRegion={region} />
        </div>
      </div>
    </>
  );
}

const panelLines = [
  <>
    <b>Email</b>, <b>web form</b> and <b>live chat</b> in one shared inbox
  </>,
  <>
    Connects to your own product with <b>webhooks</b>
  </>,
  <>
    Your data stored <b>in the EU or UK</b>
  </>,
];

/** What ChatNow does, in the words of baseline §1c, on accent-deep in both light and dark mode. */
function Panel() {
  return (
    <aside
      aria-labelledby="panel-headline"
      className="mb-5 flex flex-col gap-3.5 rounded-card-phone bg-accent-deep p-5 md:col-start-1 md:row-span-3 md:row-start-1 md:mb-0 md:justify-between md:gap-0 md:rounded-none md:px-12 md:py-10"
    >
      <div className="hidden md:block">
        <Logo onPanel />
      </div>
      <div className="flex flex-col gap-3.5 md:gap-7">
        <h2
          id="panel-headline"
          className="text-center font-display text-[22px] leading-[1.15] font-bold tracking-[-0.02em] text-white md:text-left md:text-[38px] md:leading-[1.12]"
        >
          Every customer conversation in one place
        </h2>
        <ul className="flex flex-col gap-2.5 text-[15px] leading-[1.45] text-panel-text md:gap-4.5 md:text-[17px] [&_b]:font-bold [&_b]:text-white">
          {panelLines.map((line, index) => (
            <li key={index} className="flex items-start gap-2.5">
              <svg aria-hidden="true" viewBox="0 0 20 20" className="mt-0.5 size-5 shrink-0" fill="none" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M4 10.5l4 4 8-9" className="stroke-panel-tick" />
              </svg>
              <span>{line}</span>
            </li>
          ))}
        </ul>
      </div>
      {/* Balances the logo, so the words sit in the middle of the panel. */}
      <div aria-hidden="true" className="hidden h-8 md:block" />
    </aside>
  );
}
