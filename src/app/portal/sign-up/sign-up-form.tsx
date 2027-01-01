"use client";
// A customer's sign-up (#479, docs/DESIGN.md "Customer sign-in, sign-up and passwords"). A refused one leaves every field as it was, the
// password too, with focus on the first bad one, or its message at the top of the card in view.
import { useActionState, useEffect, useRef } from "react";
import { BotCheckBox } from "@/components/bot-check-box";
import { Field } from "@/components/fields";
import { Form } from "@/components/form";
import { PasswordField } from "@/components/password-field";
import { Card, Notice, SubmitButton } from "@/components/ui";
import { signUpCustomerAction, type SignUpState } from "@/features/customer-logins/actions";
import type { BotCheckKind } from "@/features/web-form/bot-check";

const initial: SignUpState = { values: { firstName: "", surname: "", email: "" }, fieldErrors: {}, checks: 0 };

export function SignUpForm({ box }: { box: BotCheckKind }) {
  const [state, formAction, pending] = useActionState(signUpCustomerAction, initial);
  const problem = useRef<HTMLDivElement>(null);
  const e = state.fieldErrors;

  useEffect(() => {
    if (state.problem) problem.current?.scrollIntoView({ block: "center" });
  }, [state]);

  return (
    <Card className="mt-6 md:mt-7">
      <div ref={problem} role="alert">
        {state.problem && <Notice tone="danger">{state.problem}</Notice>}
      </div>
      <Form action={formAction} answer={state} className="flex flex-col gap-4.5">
        <Field label="First name" name="firstName" autoComplete="given-name" required defaultValue={state.values.firstName} error={e.firstName} answer={state} />
        <Field label="Surname" name="surname" autoComplete="family-name" required defaultValue={state.values.surname} error={e.surname} answer={state} />
        <Field label="Email" name="email" type="email" inputMode="email" autoComplete="email" required defaultValue={state.values.email} error={e.email} answer={state} />
        <PasswordField label="Password" error={e.password} answer={state} />
        <BotCheckBox key={state.checks} box={box} refusal={e.botCheck} />
        <SubmitButton pending={pending} busyLabel="Signing up">
          Sign up
        </SubmitButton>
      </Form>
    </Card>
  );
}
