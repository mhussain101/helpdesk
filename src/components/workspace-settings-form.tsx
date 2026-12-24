"use client";
// The Workspace page of Settings (#140, docs/DESIGN.md "Settings"): the workspace's name and timezone to change, with
// its subdomain and data region shown between them.
import { startTransition, useActionState, useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { saveWorkspaceSettingsAction, type WorkspaceSettingsState } from "@/features/settings/actions";
import type { WorkspaceSettingsValues } from "@/features/settings/workspace-settings";
import { TimezoneField } from "./timezone-field";
import { Field, labelClass, Notice, SubmitButton } from "./ui";

/** domain: what subdomains sit under, e.g. chatnow.help. dataRegion: its name on screen. timezones: the IANA names to offer. */
export function WorkspaceSettingsForm({
  values,
  subdomain,
  domain,
  dataRegion,
  timezones,
}: {
  values: WorkspaceSettingsValues;
  subdomain: string;
  domain: string;
  dataRegion: string;
  timezones: string[];
}) {
  const [state, formAction, pending] = useActionState(saveWorkspaceSettingsAction, {
    values,
    fieldErrors: {},
    saved: false,
    saves: 0,
  } satisfies WorkspaceSettingsState);
  const [timezone, setTimezone] = useState(state.values.timezone);
  const form = useRef<HTMLFormElement>(null);

  // A refused save puts focus on the first bad field.
  useEffect(() => {
    if (!state.saved) form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [state]);

  // Submitting through startTransition, not the form's own action, so nothing typed is cleared on a refusal.
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startTransition(() => formAction(data));
  }

  return (
    <div className="max-w-140">
      {/* Always on the page, so a screen reader announces the message when it appears, each time. */}
      <div role="status">{state.saved && !pending && <Notice tone="success">Changes saved</Notice>}</div>
      {/* Fields are 40 px inside the app, 44 px on a phone (DESIGN "Shape and depth"). */}
      <form
        ref={form}
        action={formAction}
        onSubmit={submit}
        noValidate
        className="flex flex-col gap-5 [&_input]:h-10 max-md:[&_input]:h-11 [&_select]:h-10 max-md:[&_select]:h-11"
      >
        {/* Keyed on the saves, so after one the field shows the name as it was stored. */}
        <Field
          key={state.saves}
          label="Workspace name"
          name="workspaceName"
          autoComplete="organization"
          required
          defaultValue={state.values.workspaceName}
          error={state.fieldErrors.workspaceName}
        />
        <ReadOnlyValue label="Subdomain">
          <b className="min-w-0 truncate font-semibold">{subdomain}</b>
          <span className="shrink-0 text-muted">.{domain}</span>
        </ReadOnlyValue>
        <ReadOnlyValue label="Data region" help="Can't be changed">
          {dataRegion}
        </ReadOnlyValue>
        <TimezoneField timezones={timezones} value={timezone} onChange={setTimezone} error={state.fieldErrors.timezone} />
        <div>
          <SubmitButton inApp pending={pending} busyLabel="Saving">
            Save changes
          </SubmitButton>
        </div>
      </form>
    </div>
  );
}

/** A value that can't be edited here (DESIGN "Settings"): a label over a box, never a greyed-out field. */
function ReadOnlyValue({ label, help, children }: { label: string; help?: string; children: ReactNode }) {
  const id = useId();
  return (
    <div role="group" aria-labelledby={`${id}-label`} aria-describedby={help && `${id}-help`} className="flex flex-col gap-1.5">
      <p id={`${id}-label`} className={labelClass}>
        {label}
      </p>
      <div className="flex h-10 items-center rounded-field border border-line bg-page px-4 text-base text-ink">{children}</div>
      {help && (
        <p id={`${id}-help`} className="text-[13px] text-muted">
          {help}
        </p>
      )}
    </div>
  );
}
