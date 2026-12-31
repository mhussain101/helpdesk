"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { Field } from "@/components/fields";
import { AuthCard, Notice, SubmitButton, TextLink } from "@/components/ui";
import { subdomainReminderAction, type SubdomainReminderState } from "@/features/auth/actions";

/** One answer for every well-formed email, so the page never reveals who has an account (#79). */
export function ReminderForm({ email }: { email: string }) {
  const [state, formAction, pending] = useActionState(subdomainReminderAction, { email } satisfies SubdomainReminderState);
  /** The refusal whose email has been changed since: its message goes (docs/decisions.md 103). */
  const [changedSince, setChangedSince] = useState<SubdomainReminderState>();

  // Refused on submit: straight to the field (D61, D62).
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(), [state]);

  return (
    <AuthCard title="Send reminder">
      {state.answered && (
        <Notice tone="success" role="status">
          If that email has a workspace, we&apos;ve sent a reminder
        </Notice>
      )}
      {state.tooManyTries && (
        <Notice tone="danger" role="alert">
          That&apos;s too many tries for now. Try again in an hour.
        </Notice>
      )}
      <p className="mb-5 text-muted">
        Fill in your email below and we&apos;ll send you a quick reminder of the unique web address you chose when setting up
        your account.
      </p>
      <form ref={form} action={formAction} className="flex flex-col gap-4.5" noValidate>
        <Field
          label="Work email"
          name="email"
          type="email"
          autoComplete="email"
          required
          defaultValue={state.email}
          onInput={() => setChangedSince(state)}
          error={changedSince === state ? undefined : state.error}
        />
        <SubmitButton pending={pending} busyLabel="Sending reminder">
          Remind me
        </SubmitButton>
      </form>
      <p className="mt-5 text-sm">
        <TextLink href="/sign-in">Back to sign in</TextLink>
      </p>
    </AuthCard>
  );
}
