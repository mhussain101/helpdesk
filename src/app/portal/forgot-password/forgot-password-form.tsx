"use client";
// Where a customer asks for a link to choose a new password (#483, docs/DESIGN.md "Customer sign-in, sign-up and passwords").
import { useActionState } from "react";
import { Field } from "@/components/fields";
import { Form } from "@/components/form";
import { Card, Notice, SubmitButton } from "@/components/ui";
import { forgotCustomerPasswordAction, type ForgotCustomerPasswordState } from "@/features/customer-logins/actions";

export function ForgotPasswordForm() {
  const [state, formAction, pending] = useActionState(forgotCustomerPasswordAction, { sent: false, email: "" } satisfies ForgotCustomerPasswordState);

  return (
    <Card className="mt-6 md:mt-7">
      {state.sent && (
        <Notice tone="success" role="status">
          If a login exists for that email, we&apos;ve sent a link. The link works for 60 minutes.
        </Notice>
      )}
      {state.problem && (
        <Notice tone="danger" role="alert">
          {state.problem}
        </Notice>
      )}
      <Form action={formAction} answer={state} className="flex flex-col gap-4.5">
        <Field label="Email" name="email" type="email" inputMode="email" autoComplete="email" required defaultValue={state.email} error={state.error} answer={state} />
        <SubmitButton pending={pending} busyLabel="Sending link">
          Send link
        </SubmitButton>
      </Form>
    </Card>
  );
}
