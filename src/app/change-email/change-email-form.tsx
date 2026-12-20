"use client";

import Link from "next/link";
import { startTransition, useActionState, useEffect, useRef, type FormEvent } from "react";
import { AuthCard, Field, SubmitButton } from "@/components/ui";
import { changeEmailAction, type ChangeEmailState } from "@/features/auth/actions";

/** One email field, filled with the current address so a typo can be fixed in place; no password (D84). */
export function ChangeEmailForm({ email }: { email: string }) {
  const [state, formAction, pending] = useActionState(changeEmailAction, { email } satisfies ChangeEmailState);

  // Refused on submit: straight to the field (D61, D62). Found within this form: a page Next keeps hidden after
  // leaving it (sign-up) may also hold an element with id "email".
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.error) form.current?.querySelector<HTMLInputElement>('input[name="email"]')?.focus();
  }, [state]);

  // Submitting through startTransition, not the form's own action, so nothing typed is cleared on a refusal.
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startTransition(() => formAction(data));
  }

  return (
    <AuthCard title="Change email address">
      <p className="mb-4 text-zinc-600 dark:text-zinc-400">
        We&apos;ll send a new link to this address. Links in earlier emails will stop working.
      </p>
      <form ref={form} action={formAction} onSubmit={submit} className="flex flex-col gap-4" noValidate>
        <Field label="Email address" name="email" type="email" autoComplete="email" required defaultValue={state.email} error={state.error} />
        <SubmitButton pending={pending}>Save and send email</SubmitButton>
      </form>
      <p className="mt-6 text-sm">
        <Link href="/check-email" className="font-medium text-emerald-700 underline">
          Back
        </Link>
      </p>
    </AuthCard>
  );
}
