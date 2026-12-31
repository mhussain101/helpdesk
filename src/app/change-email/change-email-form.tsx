"use client";

import { startTransition, useActionState, useEffect, useRef, type FormEvent } from "react";
import { EmailField } from "@/components/email-field";
import { AuthCard, SubmitButton, TextLink } from "@/components/ui";
import { changeEmailAction, type ChangeEmailState } from "@/features/auth/actions";
import { TooManyTries } from "../check-email/resend-button";

/** One email field, filled with the current address so a typo can be fixed in place; no password (D84). */
export function ChangeEmailForm({ email }: { email: string }) {
  const [state, formAction, pending] = useActionState(changeEmailAction, { email } satisfies ChangeEmailState);

  // Refused on submit: straight to the field (D61, D62). Found within this form: a page Next keeps hidden after
  // leaving it (sign-up) may also hold an element with id "email".
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.error) form.current?.querySelector<HTMLInputElement>('input[name="email"]')?.focus();
  }, [state]);

  // Submitting through startTransition, not the form's own action, so nothing typed is cleared on a refusal.
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startTransition(() => formAction(data));
  }

  return (
    <AuthCard title="Change email address">
      <p className="mb-5 text-muted">
        We&apos;ll send a new link to this address. Links in earlier emails will stop working.
      </p>
      {state.tooManyTries && <TooManyTries />}
      <form ref={form} action={formAction} onSubmit={submit} className="flex flex-col gap-4.5" noValidate>
        <EmailField label="Email address" defaultValue={state.email} error={state.error} answer={state} />
        <SubmitButton pending={pending} busyLabel="Saving and sending email">
          Save and send email
        </SubmitButton>
      </form>
      <p className="mt-5 text-sm">
        <TextLink href="/check-email">Back</TextLink>
      </p>
    </AuthCard>
  );
}
