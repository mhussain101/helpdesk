"use client";

import { startTransition, useActionState, useEffect, useState, useSyncExternalStore, type FormEvent } from "react";
import { Card, Field, Pill, SelectField, SubmitButton } from "@/components/ui";
import { EmailField } from "@/components/email-field";
import { PasswordField } from "@/components/password-field";
import { checkAddressAction, signUpAction, type SignUpState } from "@/features/auth/actions";
import { DATA_REGIONS, preselectDataRegion } from "@/features/auth/data-region";
import { isTimezone, preselectTimezone, timezoneGroups } from "@/features/auth/timezone";
import { checkAddress, suggestAddress, TAKEN } from "@/features/auth/workspace-address";

const initial: SignUpState = { fieldErrors: {}, values: { email: "", workspaceName: "", workspaceAddress: "", timezone: "", dataRegion: "" } };

/**
 * domain: what subdomains sit under, e.g. chatnow.help. timezones: the IANA names to offer.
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
  const available = !addressError && checked ? (
    <>
      <span className="font-semibold text-ink">
        {address}.{domain}
      </span>{" "}
      is available
    </>
  ) : undefined;
  // The pill on the label row: "Available" once the check says so, "Taken" when someone has it (#50).
  const pill = available ? <Pill tone="available">Available</Pill> : addressError === TAKEN ? <Pill tone="taken">Taken</Pill> : undefined;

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

  // Pre-selected from the browser's own timezone only, never the address's guess, until the owner picks (#94).
  const [chosenRegion, setDataRegion] = useState(state.values.dataRegion || null);
  const dataRegion = chosenRegion ?? preselectDataRegion(browserTimezone);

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
    <Card>
      <form action={formAction} onSubmit={submit} className="flex flex-col gap-4.5" noValidate>
        <EmailField label="Work email" defaultValue={state.values.email} error={e.email} />
        <PasswordField label="Password" error={e.password} />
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
          label="Subdomain"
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
          badge={pill}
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
        <SelectField
          label="Data region"
          name="dataRegion"
          required
          value={dataRegion}
          onChange={(event) => setDataRegion(event.target.value)}
          options={DATA_REGIONS}
          hint="Where your customers' conversations are stored. You can't change this later."
          error={e.dataRegion}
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
let pageOpened: Date | undefined;
const readPageOpened = () => (pageOpened ??= new Date());
