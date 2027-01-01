"use client";
// Where a customer chooses a new password (#483, docs/DESIGN.md "Customer sign-in, sign-up and passwords").
import { useActionState } from "react";
import { Form } from "@/components/form";
import { loadWhole } from "@/components/load-whole";
import { PasswordField } from "@/components/password-field";
import { Card, SubmitButton } from "@/components/ui";
import { chooseCustomerPasswordAction, type ChooseCustomerPasswordState } from "@/features/customer-logins/actions";

/** Sets the password, which signs this browser in, then loads the next page whole. */
async function chooseAndGo(prev: ChooseCustomerPasswordState, data: FormData): Promise<ChooseCustomerPasswordState> {
  const next = await chooseCustomerPasswordAction(prev, data);
  if (next.goTo) await loadWhole(next.goTo);
  return next;
}

export function ResetPasswordForm({ token }: { token: string }) {
  const [state, formAction, pending] = useActionState(chooseAndGo, {} satisfies ChooseCustomerPasswordState);

  return (
    <Card className="mt-6 md:mt-7">
      <Form action={formAction} answer={state} className="flex flex-col gap-4.5">
        <input type="hidden" name="token" value={token} />
        <PasswordField label="New password" error={state.error} answer={state} />
        <SubmitButton pending={pending} busyLabel="Setting new password">
          Set new password
        </SubmitButton>
      </Form>
    </Card>
  );
}
