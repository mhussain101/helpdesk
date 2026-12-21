"use client";

import { useActionState } from "react";
import { AuthCard, SubmitButton } from "@/components/ui";
import { resetPasswordAction, type ResetPasswordState } from "@/features/auth/actions";
import { PasswordField } from "@/components/password-field";

export function ResetPasswordForm({ token }: { token: string }) {
  const [state, formAction, pending] = useActionState(resetPasswordAction, {} satisfies ResetPasswordState);
  return (
    <AuthCard title="Choose a new password">
      <form action={formAction} className="flex flex-col gap-4.5" noValidate>
        <input type="hidden" name="token" value={token} />
        <PasswordField label="New password" error={state.error} />
        <SubmitButton pending={pending} busyLabel="Setting new password">
          Set new password
        </SubmitButton>
      </form>
    </AuthCard>
  );
}
