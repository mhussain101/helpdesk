import type { Metadata } from "next";
import { Suspense } from "react";
import { ForgotPasswordForm } from "./forgot-password-form";

export const metadata: Metadata = { title: "Forgot password · Helpdesk" };

type Search = Promise<{ email?: string }>;

export default function ForgotPasswordPage({ searchParams }: { searchParams: Search }) {
  return (
    <Suspense fallback={null}>
      <ForgotPassword searchParams={searchParams} />
    </Suspense>
  );
}

async function ForgotPassword({ searchParams }: { searchParams: Search }) {
  const { email } = await searchParams;
  return <ForgotPasswordForm email={email ?? ""} />;
}
