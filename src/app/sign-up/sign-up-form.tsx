"use client";

import Link from "next/link";
import { useActionState } from "react";
import { AuthCard, Field, SubmitButton } from "@/components/ui";
import { signUpAction, type SignUpState } from "@/features/auth/actions";
import { PASSWORD_HINT } from "@/features/auth/password-rule";

const initial: SignUpState = { fieldErrors: {}, values: { email: "", workspaceName: "" } };

export function SignUpForm() {
  const [state, formAction, pending] = useActionState(signUpAction, initial);
  const e = state.fieldErrors;
  return (
    <AuthCard title="Create your helpdesk">
      <form action={formAction} className="flex flex-col gap-4" noValidate>
        <Field label="Work email" name="email" type="email" autoComplete="email" required defaultValue={state.values.email} error={e.email} />
        <Field label="Password" name="password" type="password" autoComplete="new-password" required hint={PASSWORD_HINT} error={e.password} />
        <Field label="Workspace name" name="workspaceName" autoComplete="organization" required placeholder="Acme Support" defaultValue={state.values.workspaceName} error={e.workspaceName} />
        <SubmitButton pending={pending}>Create workspace</SubmitButton>
      </form>
      <p className="mt-6 text-sm text-zinc-600 dark:text-zinc-400">
        Already have an account?{" "}
        <Link href="/sign-in" className="font-medium text-emerald-700 underline">
          Sign in
        </Link>
      </p>
    </AuthCard>
  );
}
