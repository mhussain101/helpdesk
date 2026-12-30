"use client";

import { startTransition, useActionState, useEffect, useRef, useState, type FormEvent } from "react";
import { Field } from "@/components/fields";
import { AuthCard, SubmitButton, TextLink } from "@/components/ui";
import { forgotPasswordAction, type ForgotPasswordState } from "@/features/auth/actions";

/** Always the same answer once sent, so the page never reveals who has an account. */
export function ForgotPasswordForm({ email = "" }: { email?: string }) {
  const [state, formAction, pending] = useActionState(forgotPasswordAction, { sent: false, email } satisfies ForgotPasswordState);
  /** The refusal whose email has been changed since: its message goes. */
  const [changedSince, setChangedSince] = useState<ForgotPasswordState>();

  // Refused on submit: straight to the field (D61, D62).
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(), [state]);

  // Submitting through startTransition, not the form's own action, so nothing typed is cleared on a refusal.
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startTransition(() => formAction(data));
  }

  if (state.sent) {
    return (
      <AuthCard title="Check your email">
        <p role="status" className="mb-2">
          If an account exists for that email, we&apos;ve sent a link.
        </p>
        <p className="mb-6 text-muted">The link works for 60 minutes.</p>
        <TextLink href="/sign-in">Back to sign in</TextLink>
      </AuthCard>
    );
  }
  return (
    <AuthCard title="Forgot password">
      <p className="mb-5 text-muted">Enter your email and we&apos;ll send you a link to choose a new password.</p>
      <form ref={form} action={formAction} onSubmit={submit} className="flex flex-col gap-4.5" noValidate>
        <Field
          label="Email"
          name="email"
          type="email"
          autoComplete="email"
          required
          defaultValue={state.email}
          onChange={() => setChangedSince(state)}
          error={changedSince === state ? undefined : state.error}
        />
        <SubmitButton pending={pending} busyLabel="Sending link">
          Send link
        </SubmitButton>
      </form>
      <p className="mt-5 text-sm">
        <TextLink href="/sign-in">Back to sign in</TextLink>
      </p>
    </AuthCard>
  );
}
