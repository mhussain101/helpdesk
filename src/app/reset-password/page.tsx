import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { AuthCard, TextLink } from "@/components/ui";
import { resetLinkWorks } from "@/features/auth/password-reset";
import { getAuth } from "@/lib/auth";
import { ResetPasswordForm } from "./reset-password-form";

export const metadata: Metadata = { title: "Choose a new password · ChatNow", referrer: "no-referrer" };

type Search = Promise<{ token?: string; error?: string }>;

export default function ResetPasswordPage({ searchParams }: { searchParams: Search }) {
  return (
    <Suspense fallback={null}>
      <ResetPassword searchParams={searchParams} />
    </Suspense>
  );
}

async function ResetPassword({ searchParams }: { searchParams: Search }) {
  await connection();
  const { token = "", error } = await searchParams;
  const works = !error && (await resetLinkWorks({ auth: await getAuth() }, token));
  if (!works) {
    return (
      <AuthCard title="This link no longer works">
        <p className="mb-6">This link has expired or has already been used. Links work once, for 60 minutes.</p>
        <TextLink href="/forgot-password">Send a new link</TextLink>
      </AuthCard>
    );
  }
  return <ResetPasswordForm token={token} />;
}
