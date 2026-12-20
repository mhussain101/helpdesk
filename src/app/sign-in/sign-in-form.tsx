"use client";

import Link from "next/link";
import { useActionState } from "react";
import { AuthCard, Field, SubmitButton } from "@/components/ui";
import { signInAction, type SignInState } from "@/features/auth/actions";

export function SignInForm({ email = "", notice }: { email?: string; notice?: string }) {
  const [state, formAction, pending] = useActionState(signInAction, { error: null, email } satisfies SignInState);
  return (
    <AuthCard title="Sign in">
      {notice && (
        <p role="status" className="mb-4 rounded-md bg-emerald-50 px-3 py-2 text-sm text-emerald-900 dark:bg-emerald-950 dark:text-emerald-100">
          {notice}
        </p>
      )}
      {state.locked && (
        <div role="alert" className="mb-4 rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-950 dark:bg-amber-950 dark:text-amber-100">
          This account is locked for 15 minutes after too many wrong passwords.{" "}
          <Link href="/forgot-password" className="font-medium underline">
            Reset your password
          </Link>{" "}
          to sign in now.
        </div>
      )}
      {state.tooManyTries && (
        <div role="alert" className="mb-4 rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-950 dark:bg-amber-950 dark:text-amber-100">
          That&apos;s too many tries for now. Try again in 15 minutes.
        </div>
      )}
      <form action={formAction} className="flex flex-col gap-4" noValidate>
        <Field label="Email" name="email" type="email" autoComplete="email" required defaultValue={state.email} />
        <Field label="Password" name="password" type="password" autoComplete="current-password" required error={state.error ?? undefined} />
        <SubmitButton pending={pending}>Sign in</SubmitButton>
      </form>
      <p className="mt-4 text-sm">
        <Link href="/forgot-password" className="font-medium text-emerald-700 underline">
          Forgot password?
        </Link>
      </p>
      <p className="mt-6 text-sm text-zinc-600 dark:text-zinc-400">
        New here?{" "}
        <Link href="/sign-up" className="font-medium text-emerald-700 underline">
          Create a helpdesk
        </Link>
      </p>
    </AuthCard>
  );
}
