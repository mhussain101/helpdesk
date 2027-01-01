"use client";

import { useActionState } from "react";
import { EmailField } from "@/components/email-field";
import { Form } from "@/components/form";
import { AuthCard, SubmitButton, TextLink } from "@/components/ui";
import { changeEmailAction, type ChangeEmailState } from "@/features/auth/actions";
import { TooManyTries } from "../check-email/resend-button";

/** One email field, filled with the current address so a typo can be fixed in place; no password (D84). */
export function ChangeEmailForm({ email }: { email: string }) {
  const [state, formAction, pending] = useActionState(changeEmailAction, { email } satisfies ChangeEmailState);

  return (
    <AuthCard title="Change email address">
      <p className="mb-5 text-muted">
        We&apos;ll send a new link to this address. Links in earlier emails will stop working.
      </p>
      {state.tooManyTries && <TooManyTries />}
      <Form action={formAction} answer={state} className="flex flex-col gap-4.5">
        <EmailField label="Email address" defaultValue={state.email} error={state.error} answer={state} />
        <SubmitButton pending={pending} busyLabel="Saving and sending email">
          Save and send email
        </SubmitButton>
      </Form>
      <p className="mt-5 text-sm">
        <TextLink href="/check-email">Back</TextLink>
      </p>
    </AuthCard>
  );
}
