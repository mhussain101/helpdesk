"use client";
// A customer's sign-in (#480, docs/DESIGN.md "Customer sign-in, sign-up and passwords"). A refused one empties the password and keeps
// the email, as the staff page does.
import { useActionState, useState } from "react";
import { Field } from "@/components/fields";
import { Form } from "@/components/form";
import { loadWhole } from "@/components/load-whole";
import { Card, Notice, SubmitButton, TextLink } from "@/components/ui";
import { signInCustomerAction, type SignInState } from "@/features/customer-logins/actions";

/** Signs in, then loads the next page whole (decision 120). The button stays busy until then. */
async function signInAndGo(prev: SignInState, data: FormData): Promise<SignInState> {
  const next = await signInCustomerAction(prev, data);
  if (next.goTo) await loadWhole(next.goTo);
  return next;
}

export function SignInForm({ email = "", notice }: { email?: string; notice?: string }) {
  const [state, formAction, pending] = useActionState(signInAndGo, { email, fieldErrors: {} } satisfies SignInState);
  /** The refusal since which either field was changed: its message is about the two together (decision 129). */
  const [changedSince, setChangedSince] = useState<SignInState>();
  const errors = changedSince === state ? {} : state.fieldErrors;

  return (
    <Card className="mt-6 md:mt-7">
      {notice && (
        <Notice tone="success" role="status">
          {notice}
        </Notice>
      )}
      {state.problem && (
        <Notice tone="danger" role="alert">
          {state.problem}
        </Notice>
      )}
      <Form action={formAction} answer={state} emptied="password" onInput={() => setChangedSince(state)} className="flex flex-col gap-4.5">
        <Field label="Email" name="email" type="email" inputMode="email" autoComplete="email" required defaultValue={state.email} error={errors.email} answer={state} live />
        <Field label="Password" name="password" type="password" autoComplete="current-password" required error={errors.password} answer={state} live />
        <p className="-mt-2 text-sm">
          <TextLink href="/portal/forgot-password">Forgot password?</TextLink>
        </p>
        <SubmitButton pending={pending} busyLabel="Signing in">
          Sign in
        </SubmitButton>
      </Form>
    </Card>
  );
}
