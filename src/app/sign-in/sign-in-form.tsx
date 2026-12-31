"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef, useState } from "react";
import { Field } from "@/components/fields";
import { AuthCard, linkClass, Notice, SubmitButton, TextLink } from "@/components/ui";
import { forgetPreviewWorkspaceAction, signInAction, type SignInState } from "@/features/auth/actions";

type Props = { email?: string; ticket: string | null; notice?: string; problem?: string; preview?: boolean };

/**
 * Signs in, then loads the next page whole. Next keeps the pages this tab had open, hidden, and one that was sent here because
 * the session had ended would send the person here again as soon as it is shown (#420). The button stays busy until then.
 */
async function signInAndGo(prev: SignInState, data: FormData): Promise<SignInState> {
  const next = await signInAction(prev, data);
  if (next.signedIn) {
    const left = new Promise((resolve) => window.addEventListener("pagehide", resolve, { once: true }));
    window.location.assign(next.signedIn);
    await left;
  }
  return next;
}

export function SignInForm({ email = "", ticket, notice, problem, preview = false }: Props) {
  const [state, formAction, pending] = useActionState(signInAndGo, { fieldErrors: {}, email } satisfies SignInState);
  /** The refusal whose marked field has been changed since: its message goes (docs/decisions.md 103). */
  const [changedSince, setChangedSince] = useState<SignInState>();
  const errors = changedSince === state ? {} : state.fieldErrors;

  // Refused on submit: straight to the field (D61, D62).
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(), [state]);

  return (
    <AuthCard title="Sign in">
      {notice && (
        <Notice tone="success" role="status">
          {notice}
        </Notice>
      )}
      {problem && (
        <Notice tone="danger" role="alert">
          {problem}
        </Notice>
      )}
      {state.locked && (
        <Notice tone="danger" role="alert">
          This account is locked for 15 minutes after too many wrong passwords.{" "}
          <Link href="/forgot-password" className="font-semibold underline underline-offset-2">
            Reset your password
          </Link>{" "}
          to sign in now.
        </Notice>
      )}
      {state.tooManyTries && (
        <Notice tone="danger" role="alert">
          That&apos;s too many tries for now. Try again in 15 minutes.
        </Notice>
      )}
      <form ref={form} action={formAction} className="flex flex-col gap-4.5" noValidate>
        {ticket && <input type="hidden" name="ticket" value={ticket} />}
        {/*
          live: after Enter in the field itself the cursor doesn't move, so a screen reader needs telling.
          onInput, not onChange: React misses a change back to what was there before the form was emptied, such as the same
          password filled in again by a password manager.
        */}
        <Field
          label="Email"
          name="email"
          type="email"
          autoComplete="email"
          required
          defaultValue={state.email}
          onInput={() => errors.email && setChangedSince(state)}
          error={errors.email}
          live
        />
        <Field
          label="Password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          onInput={() => errors.password && setChangedSince(state)}
          error={errors.password}
          live
        />
        <SubmitButton pending={pending} busyLabel="Signing in">
          Sign in
        </SubmitButton>
      </form>
      <p className="mt-5 text-sm">
        <TextLink href="/forgot-password">Forgot password?</TextLink>
      </p>
      {preview && (
        // Previews remember one workspace (#78); this goes back to choosing another.
        <form action={forgetPreviewWorkspaceAction} className="mt-4 text-sm">
          <button type="submit" className={linkClass}>
            Use another subdomain
          </button>
        </form>
      )}
      <p className="mt-4 text-sm text-muted">
        New here? <TextLink href="/sign-up">Create a helpdesk</TextLink>
      </p>
    </AuthCard>
  );
}
