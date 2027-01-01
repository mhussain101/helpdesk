"use client";

import { useActionState } from "react";
import { Field } from "@/components/fields";
import { Form } from "@/components/form";
import { AuthCard, Notice, SubmitButton, TextLink } from "@/components/ui";
import { subdomainReminderAction, type SubdomainReminderState } from "@/features/auth/actions";

/** One answer for every well-formed email, so the page never reveals who has an account (#79). */
export function ReminderForm({ email }: { email: string }) {
  const [state, formAction, pending] = useActionState(subdomainReminderAction, { email } satisfies SubdomainReminderState);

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
      <Form action={formAction} answer={state} className="flex flex-col gap-4.5">
        <Field
          label="Work email"
          name="email"
          type="email"
          autoComplete="email"
          required
          defaultValue={state.email}
          error={state.error}
          answer={state}
        />
        <SubmitButton pending={pending} busyLabel="Sending reminder">
          Remind me
        </SubmitButton>
      </Form>
      <p className="mt-5 text-sm">
        <TextLink href="/sign-in">Back to sign in</TextLink>
      </p>
    </AuthCard>
  );
}
