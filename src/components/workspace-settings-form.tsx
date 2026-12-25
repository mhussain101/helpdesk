"use client";
// The Workspace page of Settings (#140, docs/DESIGN.md "Settings"): the workspace's name and timezone to change, with
// its subdomain and data region shown between them.
import { startTransition, useActionState, useEffect, useId, useLayoutEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { saveWorkspaceSettingsAction, type WorkspaceSettingsState } from "@/features/settings/actions";
import type { WorkspaceSettingsValues } from "@/features/settings/workspace-settings";
import { ChangeSubdomainDialog } from "./change-subdomain-dialog";
import { TimezoneField } from "./timezone-field";
import { Field, inAppFieldsClass, labelClass, Notice, smallButtonClass, SubmitButton } from "./ui";

/** values: the name and timezone as they are stored. domain: what subdomains sit under, e.g. chatnow.help. dataRegion: its name on screen. timezones: the IANA names to offer. email: the owner's. subdomainChangeableOn: "23 Jan 2027" when the subdomain can't be changed until then (#152). */
export function WorkspaceSettingsForm({
  values,
  subdomain,
  domain,
  dataRegion,
  timezones,
  email,
  subdomainChangeableOn,
}: {
  values: WorkspaceSettingsValues;
  subdomain: string;
  domain: string;
  dataRegion: string;
  timezones: string[];
  email: string;
  subdomainChangeableOn: string | null;
}) {
  const [state, formAction, pending] = useActionState(saveWorkspaceSettingsAction, {
    values,
    fieldErrors: {},
    saved: false,
  } satisfies WorkspaceSettingsState);
  const [name, setName] = useState(state.values.workspaceName);
  const [timezone, setTimezone] = useState(state.values.timezone);
  const form = useRef<HTMLFormElement>(null);
  const [changingSubdomain, setChangingSubdomain] = useState(false);
  const changeSubdomain = useRef<HTMLButtonElement>(null);
  // Next keeps a page you leave, hidden, with its form as it was: its fields need IDs of their own.
  const formId = useId();

  // After a save, here or in the copy of this form on Settings' other address, the fields show what was stored:
  // otherwise a kept form would come back with the old values and save them again.
  const [shown, setShown] = useState({ values, state });
  if (shown.values.workspaceName !== values.workspaceName || shown.values.timezone !== values.timezone) {
    setShown({ values, state });
    setName(values.workspaceName);
    setTimezone(values.timezone);
  } else if (shown.state !== state) {
    setShown({ values, state });
    if (state.saved) setName(state.values.workspaceName);
  }

  // "Changes saved" is gone when you leave the page and come back.
  const [left, setLeft] = useState<WorkspaceSettingsState | null>(null);
  useLayoutEffect(() => () => setLeft(state), [state]);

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
      <div role="status">{state.saved && state !== left && !pending && <Notice tone="success">Changes saved</Notice>}</div>
      <form ref={form} action={formAction} onSubmit={submit} noValidate className={`flex flex-col gap-5 ${inAppFieldsClass}`}>
        <Field
          label="Workspace name"
          id={`${formId}-name`}
          name="workspaceName"
          autoComplete="organization"
          required
          value={name}
          onChange={(event) => setName(event.target.value)}
          error={state.fieldErrors.workspaceName}
        />
        <ReadOnlyValue
          label="Subdomain"
          action={
            <button ref={changeSubdomain} type="button" onClick={() => setChangingSubdomain(true)} className={smallButtonClass("outline")}>
              Change subdomain
            </button>
          }
        >
          <b className="min-w-0 truncate font-semibold">{subdomain}</b>
          <span className="shrink-0 text-muted">.{domain}</span>
        </ReadOnlyValue>
        <ReadOnlyValue label="Data region" help="Can't be changed">
          {dataRegion}
        </ReadOnlyValue>
        <TimezoneField
          id={`${formId}-timezone`}
          timezones={timezones}
          value={timezone}
          onChange={setTimezone}
          error={state.fieldErrors.timezone}
        />
        <div>
          <SubmitButton inApp pending={pending} busyLabel="Saving">
            Save changes
          </SubmitButton>
        </div>
      </form>
      {/* Outside the form above: it has a form of its own. */}
      {changingSubdomain && (
        <ChangeSubdomainDialog
          domain={domain}
          email={email}
          changeableOn={subdomainChangeableOn}
          onClose={() => {
            setChangingSubdomain(false);
            changeSubdomain.current?.focus();
          }}
        />
      )}
    </div>
  );
}

/** A value that can't be edited here (DESIGN "Settings"): a label over a box, never a greyed-out field. action: its one button, to the right of the box, or under it when there is no room. */
function ReadOnlyValue({ label, help, action, children }: { label: string; help?: string; action?: ReactNode; children: ReactNode }) {
  const id = useId();
  return (
    <div role="group" aria-labelledby={`${id}-label`} aria-describedby={help && `${id}-help`} className="flex flex-col gap-1.5">
      <p id={`${id}-label`} className={labelClass}>
        {label}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex h-10 min-w-0 flex-[1_1_16rem] items-center rounded-field border border-line bg-page px-4 text-base text-ink">{children}</div>
        {action}
      </div>
      {help && (
        <p id={`${id}-help`} className="text-[13px] text-muted">
          {help}
        </p>
      )}
    </div>
  );
}
