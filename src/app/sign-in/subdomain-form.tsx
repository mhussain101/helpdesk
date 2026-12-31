"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { Field } from "@/components/fields";
import { AuthCard, Notice, SubmitButton, TextLink } from "@/components/ui";
import { chooseSubdomainAction, type ChooseSubdomainState } from "@/features/auth/actions";

// "Sign in" on the root site (#78, baseline §1g): which helpdesk, then that subdomain's own sign-in page.
type Props = { domain: string; email: string; ticket: string | null; notice?: string; problem?: string };

export function SubdomainForm({ domain, email, ticket, notice, problem }: Props) {
  const [state, formAction, pending] = useActionState(chooseSubdomainAction, { subdomain: "" } satisfies ChooseSubdomainState);
  /** The refusal whose subdomain has been changed since: its message goes (docs/decisions.md 103). */
  const [changedSince, setChangedSince] = useState<ChooseSubdomainState>();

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
      <form ref={form} action={formAction} className="flex flex-col gap-4.5" noValidate>
        <input type="hidden" name="email" value={email} />
        {ticket && <input type="hidden" name="ticket" value={ticket} />}
        <Field
          label="Subdomain"
          name="subdomain"
          suffix={`.${domain}`}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          required
          defaultValue={state.subdomain}
          onChange={() => setChangedSince(state)}
          error={changedSince === state ? undefined : state.error}
          live
        />
        {/* Under the field (baseline §1g): its reminder page (#79). An email known from a link goes along. */}
        <p className="-mt-2 text-sm">
          <TextLink href={email ? `/forgot-subdomain?email=${encodeURIComponent(email)}` : "/forgot-subdomain"}>
            Forgot your subdomain?
          </TextLink>
        </p>
        <SubmitButton pending={pending} busyLabel="Continuing">
          Continue
        </SubmitButton>
      </form>
      <p className="mt-5 text-sm text-muted">
        New here? <TextLink href="/sign-up">Create a helpdesk</TextLink>
      </p>
    </AuthCard>
  );
}
