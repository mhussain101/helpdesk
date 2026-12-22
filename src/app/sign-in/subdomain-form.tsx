"use client";

import { useActionState } from "react";
import { AuthCard, Field, Notice, SubmitButton, TextLink } from "@/components/ui";
import { chooseSubdomainAction, type ChooseSubdomainState } from "@/features/auth/actions";

// "Sign in" on the root site (#78, baseline §1g): which helpdesk, then that subdomain's own sign-in page.
export function SubdomainForm({ domain, email, notice }: { domain: string; email: string; notice?: string }) {
  const [state, formAction, pending] = useActionState(chooseSubdomainAction, { subdomain: "" } satisfies ChooseSubdomainState);
  return (
    <AuthCard title="Sign in">
      {notice && (
        <Notice tone="success" role="status">
          {notice}
        </Notice>
      )}
      <form action={formAction} className="flex flex-col gap-4.5" noValidate>
        <input type="hidden" name="email" value={email} />
        <Field
          label="Subdomain"
          name="subdomain"
          suffix={`.${domain}`}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          required
          defaultValue={state.subdomain}
          error={state.error}
          live
        />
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
