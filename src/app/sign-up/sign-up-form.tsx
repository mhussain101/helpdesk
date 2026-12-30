"use client";

import { startTransition, useActionState, useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import { Field, SelectField } from "@/components/fields";
import { Card, SubmitButton } from "@/components/ui";
import { EmailField } from "@/components/email-field";
import { PasswordField } from "@/components/password-field";
import { SubdomainField } from "@/components/subdomain-field";
import { TimezoneField } from "@/components/timezone-field";
import { checkAddressAction, signUpAction, type SignUpState } from "@/features/auth/actions";
import { preselectTimezone } from "@/features/auth/timezone";
import { suggestAddress } from "@/features/auth/workspace-address";
import { REGIONS } from "@/lib/regions";

const initial: SignUpState = { fieldErrors: {}, values: { email: "", workspaceName: "", workspaceAddress: "", timezone: "", dataRegion: "" } };

/**
 * domain: what subdomains sit under, e.g. chatnow.help. timezones: the IANA names to offer.
 * addressTimezone: the timezone guessed from the visitor's internet address, if any. suggestedRegion: the code of the
 * data region for the country it is in, if any.
 */
export function SignUpForm({
  domain,
  timezones,
  addressTimezone,
  suggestedRegion,
}: {
  domain: string;
  timezones: string[];
  addressTimezone: string | null;
  suggestedRegion: string | null;
}) {
  const [state, formAction, pending] = useActionState(signUpAction, initial);
  const e = state.fieldErrors;

  const [workspaceName, setWorkspaceName] = useState(state.values.workspaceName);
  const [address, setAddress] = useState(state.values.workspaceAddress);
  // The address follows the workspace name until the owner edits it.
  const [addressEdited, setAddressEdited] = useState(false);

  // Pre-selected: the browser's own timezone, else the address's guess, else blank (never UTC), until the owner
  // picks another (or a refused submit sends one back). On the server the browser's is not known yet.
  const browserTimezone = useSyncExternalStore(noSubscription, readBrowserTimezone, () => null);
  const [chosenTimezone, setTimezone] = useState(state.values.timezone || null);
  const timezone = chosenTimezone ?? preselectTimezone(browserTimezone, addressTimezone) ?? "";

  // Pre-selected from the visitor's country, else blank so the owner has to choose (#213).
  const [chosenRegion, setDataRegion] = useState(state.values.dataRegion || null);
  const dataRegion = chosenRegion ?? suggestedRegion ?? "";

  // Refused on submit: straight to the first bad field (D61, D62).
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(), [state]);

  // Submitting through startTransition, not the form's own action, so nothing typed is cleared on a refusal.
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startTransition(() => formAction(data));
  }

  return (
    <Card>
      <form ref={form} action={formAction} onSubmit={submit} className="flex flex-col gap-4.5" noValidate>
        <EmailField label="Work email" defaultValue={state.values.email} error={e.email} />
        <PasswordField label="Password" error={e.password} answer={state} />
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
          error={workspaceName === state.values.workspaceName ? e.workspaceName : undefined}
        />
        <SubdomainField
          label="Subdomain"
          name="workspaceAddress"
          placeholder="acme"
          domain={domain}
          value={address}
          onChange={(typed) => {
            setAddressEdited(true);
            setAddress(typed);
          }}
          check={checkAddressAction}
          refused={{ subdomain: state.values.workspaceAddress, error: e.workspaceAddress }}
        />
        <TimezoneField
          timezones={timezones}
          value={timezone}
          onChange={setTimezone}
          error={timezone === state.values.timezone ? e.timezone : undefined}
        />
        <SelectField
          label="Data region"
          name="dataRegion"
          required
          value={dataRegion}
          onChange={(event) => setDataRegion(event.target.value)}
          placeholder="Choose a data region"
          options={REGIONS.map(({ code, label }) => ({ value: code, label }))}
          hint="Where your customers' conversations and your team's sign-in details are stored. You can't change this later."
          error={dataRegion === state.values.dataRegion ? e.dataRegion : undefined}
        />
        <SubmitButton pending={pending} busyLabel="Creating workspace">
          Create workspace
        </SubmitButton>
      </form>
    </Card>
  );
}

// The browser's timezone never changes while the page is open, so there is nothing to subscribe to.
const noSubscription = () => () => {};
const readBrowserTimezone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || null;
