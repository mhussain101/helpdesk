import type { Metadata } from "next";
import { Suspense } from "react";
import { ReminderForm } from "./reminder-form";

export const metadata: Metadata = { title: "Send reminder · ChatNow" };

type Search = Promise<{ email?: string }>;

// "Forgot your subdomain?" (#79, baseline §1g), linked from "Sign in" on the root site.
export default function ForgotSubdomainPage({ searchParams }: { searchParams: Search }) {
  return (
    <Suspense fallback={null}>
      <ForgotSubdomain searchParams={searchParams} />
    </Suspense>
  );
}

async function ForgotSubdomain({ searchParams }: { searchParams: Search }) {
  const { email } = await searchParams;
  return <ReminderForm email={email ?? ""} />;
}
