import type { Metadata } from "next";
import { headers } from "next/headers";
import { Suspense } from "react";
import { PageBanner } from "@/components/ui";
import { addressDomain } from "@/features/auth/address-availability";
import { demoNoticeOn } from "@/features/auth/demo-notice";
import { timezoneList } from "@/features/auth/timezone";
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
  // Vercel's guess at the visitor's timezone from their internet address; absent locally.
  const addressTimezone = (await headers()).get("x-vercel-ip-timezone");
  // Read per request (after headers()), so turning DEMO_NOTICE off in Vercel needs no new build.
  return (
    <>
      {demoNoticeOn() && <PageBanner>Demo environment, do not enter real customer data</PageBanner>}
      <SignUpForm domain={addressDomain()} timezones={timezoneList()} addressTimezone={addressTimezone} />
    </>
  );
}
