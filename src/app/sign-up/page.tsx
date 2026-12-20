import type { Metadata } from "next";
import { headers } from "next/headers";
import { Suspense } from "react";
import { addressDomain } from "@/features/auth/address-availability";
import { timezoneList } from "@/features/auth/timezone";
import { SignUpForm } from "./sign-up-form";

export const metadata: Metadata = { title: "Sign up · Helpdesk" };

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
  return <SignUpForm domain={addressDomain()} timezones={timezoneList()} addressTimezone={addressTimezone} />;
}
