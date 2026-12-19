"use client";

import Link from "next/link";
import { useActionState } from "react";
import { AuthCard, Field, SubmitButton } from "@/components/ui";
import { signInAction, type SignInState } from "@/features/auth/actions";

const initial: SignInState = { error: null, email: "" };

export function SignInForm() {
  const [state, formAction, pending] = useActionState(signInAction, initial);
  return (
    <AuthCard title="Sign in">
      <form action={formAction} className="flex flex-col gap-4" noValidate>
        <Field label="Email" name="email" type="email" autoComplete="email" required defaultValue={state.email} />
        <Field label="Password" name="password" type="password" autoComplete="current-password" required error={state.error ?? undefined} />
        <SubmitButton pending={pending}>Sign in</SubmitButton>
      </form>
      <p className="mt-6 text-sm text-zinc-600 dark:text-zinc-400">
        New here?{" "}
        <Link href="/sign-up" className="font-medium text-emerald-700 underline">
          Create a helpdesk
        </Link>
      </p>
    </AuthCard>
  );
}
