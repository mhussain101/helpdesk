"use client";

import Link from "next/link";
import { startTransition, useActionState, useEffect, useState, useSyncExternalStore, type FormEvent } from "react";
import { AuthCard, Field, SelectField, SubmitButton } from "@/components/ui";
import { checkAddressAction, signUpAction, type SignUpState } from "@/features/auth/actions";
import { PASSWORD_HINT } from "@/features/auth/password-rule";
import { isTimezone, preselectTimezone, timezoneGroups } from "@/features/auth/timezone";
import { checkAddress, suggestAddress } from "@/features/auth/workspace-address";

const initial: SignUpState = { fieldErrors: {}, values: { email: "", workspaceName: "", workspaceAddress: "", timezone: "" } };

/**
 * domain: what workspace addresses sit under, e.g. chatnow.help. timezones: the IANA names to offer.
 * addressTimezone: the timezone guessed from the visitor's internet address, if any.
 */
export function SignUpForm({
  domain,
  timezones,
  addressTimezone,
}: {
  domain: string;
  timezones: string[];
  addressTimezone: string | null;
}) {
  const [state, formAction, pending] = useActionState(signUpAction, initial);
  const e = state.fieldErrors;

  const [workspaceName, setWorkspaceName] = useState(state.values.workspaceName);
  const [address, setAddress] = useState(state.values.workspaceAddress);
  // The address follows the workspace name until the owner edits it.
  const [addressEdited, setAddressEdited] = useState(false);

  // The rules are checked as the owner types; whether someone has the address needs the server.
  const ruleError = address ? checkAddress(address) : null;
  const [availability, setAvailability] = useState<{ address: string; error: string | null } | null>(null);
  useEffect(() => {
    if (!address || checkAddress(address)) return;
    let current = true;
    const timer = setTimeout(async () => {
      const result = await checkAddressAction(address);
      if (current) setAvailability({ address, ...result });
    }, 300);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [address]);
  const checked = availability?.address === address ? availability : null;
  // A refusal from the last submit stands until the owner changes the address.
  const submitError = address === state.values.workspaceAddress ? e.workspaceAddress : undefined;
  const addressError = submitError ?? ruleError ?? checked?.error ?? undefined;
  const available = !addressError && checked ? `${address}.${domain} is available` : undefined;

  // Pre-selected: the browser's own timezone, else the address's guess, else blank (never UTC), until the owner
  // picks another (or a refused submit sends one back). On the server the browser's is not known yet.
  const browserTimezone = useSyncExternalStore(noSubscription, readBrowserTimezone, () => null);
  const [chosenTimezone, setTimezone] = useState(state.values.timezone || null);
  const timezone = chosenTimezone ?? preselectTimezone(browserTimezone, addressTimezone) ?? "";
  // The browser may spell its timezone differently from the server's list (Asia/Kolkata, Asia/Calcutta): offer it too.
  // Offsets only once in the browser: the page may be built in advance, and they change with summer time.
  const now = useSyncExternalStore(noSubscription, readPageOpened, () => null);
  const offered = !isTimezone(timezone) || timezones.includes(timezone) ? timezones : [timezone, ...timezones];
  const timezoneOptions = timezoneGroups(offered, now);

  // Taken on submit (someone else got it first): send the owner straight to the field.
  useEffect(() => {
    if (state.fieldErrors.workspaceAddress) document.getElementById("workspaceAddress")?.focus();
  }, [state]);

  // Submitting through startTransition, not the form's own action, so nothing typed is cleared on a refusal.
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startTransition(() => formAction(data));
  }

  return (
    <AuthCard title="Create your helpdesk">
      <form action={formAction} onSubmit={submit} className="flex flex-col gap-4" noValidate>
        <Field label="Work email" name="email" type="email" autoComplete="email" required defaultValue={state.values.email} error={e.email} />
        <Field label="Password" name="password" type="password" autoComplete="new-password" required hint={PASSWORD_HINT} error={e.password} />
        <Field
          label="Workspace name"
          name="workspaceName"
          autoComplete="organization"
          required
          placeholder="Acme Support"
          value={workspaceName}
          onChange={(event) => {
            setWorkspaceName(event.target.value);
            if (!addressEdited) setAddress(suggestAddress(event.target.value));
          }}
          error={e.workspaceName}
        />
        <Field
          label="Workspace address"
          name="workspaceAddress"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          required
          placeholder="acme"
          suffix={`.${domain}`}
          live
          value={address}
          onChange={(event) => {
            setAddressEdited(true);
            setAddress(event.target.value);
          }}
          hint={available}
          error={addressError}
        />
        <SelectField
          label="Timezone"
          name="timezone"
          required
          value={timezone}
          onChange={(event) => setTimezone(event.target.value)}
          options={timezoneOptions}
          placeholder="Choose a timezone"
          error={timezone === state.values.timezone ? e.timezone : undefined}
        />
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

// The browser's timezone never changes while the page is open, so there is nothing to subscribe to.
const noSubscription = () => () => {};
const readBrowserTimezone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || null;
let pageOpened: Date | undefined;
const readPageOpened = () => (pageOpened ??= new Date());
