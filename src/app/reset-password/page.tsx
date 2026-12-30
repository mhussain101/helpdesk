import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { AuthCard, TextLink } from "@/components/ui";
import { resetLinkWorks } from "@/features/auth/password-reset";
import { staffWorkspaceHere } from "@/features/workspaces/staff-workspace";
import { getStaffAuth } from "@/lib/auth";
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
  // The link is for a login at this subdomain's workspace, and works nowhere else (#215).
  const workspace = await staffWorkspaceHere();
  const works = !error && workspace && (await resetLinkWorks({ auth: await getStaffAuth(workspace) }, token));
  if (!works) {
    return (
      <AuthCard title="This link no longer works">
        <p className="mb-6">This link has expired, has already been used, or a newer one was sent. Links work once, for 60 minutes.</p>
        <TextLink href="/forgot-password">Send a new link</TextLink>
      </AuthCard>
    );
  }
  return <ResetPasswordForm token={token} />;
}
