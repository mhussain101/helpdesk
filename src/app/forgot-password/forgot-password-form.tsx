"use client";

import Link from "next/link";
import { useActionState } from "react";
import { AuthCard, Field, SubmitButton } from "@/components/ui";
import { forgotPasswordAction, type ForgotPasswordState } from "@/features/auth/actions";

/** Always the same answer once sent, so the page never reveals who has an account. */
export function ForgotPasswordForm({ email = "" }: { email?: string }) {
  const [state, formAction, pending] = useActionState(forgotPasswordAction, { sent: false, email } satisfies ForgotPasswordState);
  if (state.sent) {
    return (
      <AuthCard title="Check your email">
        <p role="status" className="mb-2">
          If an account exists for that email, we&apos;ve sent a link.
        </p>
        <p className="mb-6 text-zinc-600 dark:text-zinc-400">The link works for 60 minutes.</p>
        <Link href="/sign-in" className="font-medium text-emerald-700 underline">
          Back to sign in
        </Link>
      </AuthCard>
    );
  }
  return (
    <AuthCard title="Forgot password">
      <p className="mb-4 text-zinc-600 dark:text-zinc-400">Enter your email and we&apos;ll send you a link to choose a new password.</p>
      <form action={formAction} className="flex flex-col gap-4" noValidate>
        <Field label="Email" name="email" type="email" autoComplete="email" required defaultValue={state.email} error={state.error} />
        <SubmitButton pending={pending}>Send link</SubmitButton>
      </form>
      <p className="mt-6 text-sm text-zinc-600 dark:text-zinc-400">
        <Link href="/sign-in" className="font-medium text-emerald-700 underline">
          Back to sign in
        </Link>
      </p>
    </AuthCard>
  );
}
