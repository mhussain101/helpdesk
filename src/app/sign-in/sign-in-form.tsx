"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Field } from "@/components/fields";
import { AuthCard, linkClass, Notice, SubmitButton, TextLink } from "@/components/ui";
import { forgetPreviewWorkspaceAction, signInAction, type SignInState } from "@/features/auth/actions";

type Props = { email?: string; ticket: string | null; notice?: string; problem?: string; preview?: boolean };

export function SignInForm({ email = "", ticket, notice, problem, preview = false }: Props) {
  const [state, formAction, pending] = useActionState(signInAction, { error: null, email } satisfies SignInState);
  return (
    <AuthCard title="Sign in">
      {notice && (
        <Notice tone="success" role="status">
          {notice}
        </Notice>
      )}
      {problem && (
        <Notice tone="danger" role="alert">
          {problem}
        </Notice>
      )}
      {state.locked && (
        <Notice tone="danger" role="alert">
          This account is locked for 15 minutes after too many wrong passwords.{" "}
          <Link href="/forgot-password" className="font-semibold underline underline-offset-2">
            Reset your password
          </Link>{" "}
          to sign in now.
        </Notice>
      )}
      {state.tooManyTries && (
        <Notice tone="danger" role="alert">
          That&apos;s too many tries for now. Try again in 15 minutes.
        </Notice>
      )}
      <form action={formAction} className="flex flex-col gap-4.5" noValidate>
        {ticket && <input type="hidden" name="ticket" value={ticket} />}
        <Field label="Email" name="email" type="email" autoComplete="email" required defaultValue={state.email} />
        <Field label="Password" name="password" type="password" autoComplete="current-password" required error={state.error ?? undefined} />
        <SubmitButton pending={pending} busyLabel="Signing in">
          Sign in
        </SubmitButton>
      </form>
      <p className="mt-5 text-sm">
        <TextLink href="/forgot-password">Forgot password?</TextLink>
      </p>
      {preview && (
        // Previews remember one workspace (#78); this goes back to choosing another.
        <form action={forgetPreviewWorkspaceAction} className="mt-4 text-sm">
          <button type="submit" className={linkClass}>
            Use another subdomain
          </button>
        </form>
      )}
      <p className="mt-4 text-sm text-muted">
        New here? <TextLink href="/sign-up">Create a helpdesk</TextLink>
      </p>
    </AuthCard>
  );
}
