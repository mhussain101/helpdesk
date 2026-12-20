"use client";

import { useActionState } from "react";
import { AuthCard, Field, SubmitButton } from "@/components/ui";
import { resetPasswordAction, type ResetPasswordState } from "@/features/auth/actions";
import { PASSWORD_HINT } from "@/features/auth/password-rule";

export function ResetPasswordForm({ token }: { token: string }) {
  const [state, formAction, pending] = useActionState(resetPasswordAction, {} satisfies ResetPasswordState);
  return (
    <AuthCard title="Choose a new password">
      <form action={formAction} className="flex flex-col gap-4" noValidate>
        <input type="hidden" name="token" value={token} />
        <Field
          label="New password"
          name="password"
          type="password"
          autoComplete="new-password"
          required
          hint={PASSWORD_HINT}
          error={state.error}
        />
        <SubmitButton pending={pending}>Set new password</SubmitButton>
      </form>
    </AuthCard>
  );
}
