"use client";

import { useActionState } from "react";
import { Field } from "@/components/fields";
import { Form } from "@/components/form";
import { AuthCard, Notice, SubmitButton, TextLink } from "@/components/ui";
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
        <p className="mb-6 text-muted">The link works for 60 minutes.</p>
        <TextLink href="/sign-in">Back to sign in</TextLink>
      </AuthCard>
    );
  }
  return (
    <AuthCard title="Forgot password">
      {state.tooManyTries && (
        <Notice tone="danger" role="alert">
          That&apos;s too many tries for now. Try again in an hour.
        </Notice>
      )}
      <p className="mb-5 text-muted">Enter your email and we&apos;ll send you a link to choose a new password.</p>
      <Form action={formAction} answer={state} className="flex flex-col gap-4.5">
        <Field
          label="Email"
          name="email"
          type="email"
          autoComplete="email"
          required
          defaultValue={state.email}
          error={state.error}
          answer={state}
        />
        <SubmitButton pending={pending} busyLabel="Sending link">
          Send link
        </SubmitButton>
      </Form>
      <p className="mt-5 text-sm">
        <TextLink href="/sign-in">Back to sign in</TextLink>
      </p>
    </AuthCard>
  );
}
