"use client";
// The Workspace page of Settings (#140, docs/DESIGN.md "Settings"): the workspace's name and timezone to change, with
// its subdomain and data region shown between them. A new name that would change the sender name too asks first (#153).
import { useEffect, useId, useRef, useState } from "react";
import { saveWorkspaceSettingsAction, type WorkspaceSettingsState } from "@/features/settings/actions";
import type { WorkspaceSettingsValues } from "@/features/settings/workspace-settings";
import { ChangeSubdomainDialog } from "./change-subdomain-dialog";
import { ReadOnlyValue } from "./read-only-value";
import { RenameSenderDialog } from "./rename-sender-dialog";
import { TimezoneField } from "./timezone-field";
import { Field } from "./fields";
import { Button, Notice, SubmitButton } from "./ui";
import { useChangedFields } from "./use-changed-fields";
import { useSettingsForm } from "./use-settings-form";

/** values: the name and timezone as they are stored. domain: what subdomains sit under, e.g. chatnow.help. dataRegion: its name on screen. timezones: the IANA names to offer. email: the owner's. subdomainChangeableOn: "23 Jan 2027" when the subdomain can't be changed until then (#152). storage: how much of its 1 GB of files it uses (#201). */
export function WorkspaceSettingsForm({
  values,
  subdomain,
  domain,
  dataRegion,
  timezones,
  email,
  subdomainChangeableOn,
  storage,
}: {
  values: WorkspaceSettingsValues;
  subdomain: string;
  domain: string;
  dataRegion: string;
  timezones: string[];
  email: string;
  subdomainChangeableOn: string | null;
  storage: { used: string; full: boolean };
}) {
  const { state, pending, form, formAction, submit, send, answered } = useSettingsForm<WorkspaceSettingsState>(saveWorkspaceSettingsAction, {
    values,
    fieldErrors: {},
    saved: false,
  });
  const { changed, onChange } = useChangedFields(state);
  const [name, setName] = useState(state.values.workspaceName);
  const [timezone, setTimezone] = useState(state.values.timezone);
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

  // The question about the sender name, until it is cancelled or answered. Then focus goes back to Save changes.
  const [cancelled, setCancelled] = useState<WorkspaceSettingsState | null>(null);
  const senderNameChange = answered && state !== cancelled ? state.senderNameChange : undefined;
  const asking = senderNameChange !== undefined;
  const asked = useRef(false);
  useEffect(() => {
    if (asked.current && !asking) form.current?.querySelector<HTMLElement>('button[type="submit"]')?.focus();
    asked.current = asking;
  }, [asking, form]);

  function proceed() {
    const data = new FormData(form.current!);
    data.set("renameSender", "yes");
    send(data);
  }

  return (
    <div className="max-w-140">
      {/* Always on the page, so a screen reader announces the message when it appears, each time. */}
      <div role="status">{state.saved && answered && !pending && <Notice tone="success">Changes saved</Notice>}</div>
      <form ref={form} action={formAction} onSubmit={submit} onChange={onChange} noValidate className="flex flex-col gap-5">
        <Field
          label="Workspace name"
          fieldSize="app"
          id={`${formId}-name`}
          name="workspaceName"
          autoComplete="organization"
          required
          value={name}
          onChange={(event) => setName(event.target.value)}
          error={changed("workspaceName") ? undefined : state.fieldErrors.workspaceName}
        />
        <ReadOnlyValue
          label="Subdomain"
          action={
            <Button ref={changeSubdomain} look="outline" size="small" onClick={() => setChangingSubdomain(true)}>
              Change subdomain
            </Button>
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
          fieldSize="app"
          timezones={timezones}
          value={timezone}
          onChange={setTimezone}
          error={state.fieldErrors.timezone}
        />
        <div className="-mb-5">
          <Notice tone={storage.full ? "danger" : "info"}>
            Files:{" "}
            <b className="font-semibold">
              {storage.used} of 1 GB used{storage.full && "."}
            </b>
            {storage.full && " New files can't be attached, and files customers send are left out."}
          </Notice>
        </div>
        <div>
          <SubmitButton inApp pending={pending} busyLabel="Saving">
            Save changes
          </SubmitButton>
        </div>
      </form>
      {/* Outside the form above: each has a form of its own. */}
      {senderNameChange && <RenameSenderDialog {...senderNameChange} pending={pending} onProceed={proceed} onClose={() => setCancelled(state)} />}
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
