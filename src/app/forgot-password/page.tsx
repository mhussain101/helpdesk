import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { currentSite } from "@/features/tenancy/current-site";
import { ForgotPasswordForm } from "./forgot-password-form";

export const metadata: Metadata = { title: "Forgot password · ChatNow" };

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
  // A password belongs to a login at one workspace (#215), so the root site has none to reset: which subdomain first.
  if ((await currentSite()).kind === "root") redirect(email ? `/sign-in?email=${encodeURIComponent(email)}` : "/sign-in");
  return <ForgotPasswordForm email={email ?? ""} />;
}
