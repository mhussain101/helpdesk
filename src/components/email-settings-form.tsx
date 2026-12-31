"use client";
// The Email page of Settings (#153, docs/DESIGN.md "Settings"): the helpdesk's address to copy, the sender name and the
// "Powered by ChatNow" switch to change, then the support addresses (#203) and the own domain (#205), then how much of the day's email limit is used.
import { useId, useState, type ReactNode } from "react";
import { saveEmailSettingsAction, type EmailSettingsState } from "@/features/settings/actions";
import type { EmailSettingsValues } from "@/features/settings/email-settings";
import { limitInSettings, withCommas } from "@/features/customer-email/daily-limit";
import { CopyButton } from "./copy-button";
import { ReadOnlyValue } from "./read-only-value";
import { Switch } from "./switch";
import { Field } from "./fields";
import { Notice, SubmitButton } from "./ui";
import { useChangedFields } from "./use-changed-fields";
import { useSettingsForm } from "./use-settings-form";

/** values: the sender name and the switch as they are stored. address: the built-in one. replyAddress: the support address that emails to customers come from (#206), or null. usedToday: how many of today's reply emails have gone. children: the page's parts between the form and the daily limit. */
export function EmailSettingsForm({ values, address, replyAddress, usedToday, children }: { values: EmailSettingsValues; address: string; replyAddress: string | null; usedToday: number; children: ReactNode }) {
  const { state, pending, form, formAction, submit, answered } = useSettingsForm<EmailSettingsState>(saveEmailSettingsAction, {
    values,
    fieldErrors: {},
    saved: false,
  });
  const { changed, onChange } = useChangedFields(state);
  const [senderName, setSenderName] = useState(values.senderName);
  const [poweredBy, setPoweredBy] = useState(values.poweredByOnEmails);
  const id = useId();
  const limit = limitInSettings(replyAddress !== null, usedToday);

  // After a save, or when the workspace's new name changed the sender name, the fields show what is stored: otherwise a
  // form Next kept would come back with the old values and save them again.
  const [shown, setShown] = useState({ values, state });
  if (shown.values.senderName !== values.senderName || shown.values.poweredByOnEmails !== values.poweredByOnEmails) {
    setShown({ values, state });
    setSenderName(values.senderName);
    setPoweredBy(values.poweredByOnEmails);
  } else if (shown.state !== state) {
    setShown({ values, state });
    if (state.saved) setSenderName(state.values.senderName);
  }

  return (
    <div className="max-w-160">
      {/* Always on the page, so a screen reader announces the message when it appears, each time. */}
      <div role="status">{state.saved && answered && !pending && <Notice tone="success">Changes saved</Notice>}</div>
      <form ref={form} action={formAction} onSubmit={submit} onChange={onChange} noValidate className="flex flex-col gap-5">
        <ReadOnlyValue
          label="Your helpdesk's email address"
          help={replyAddress ? `Email sent to this address becomes a ticket. Your replies come from ${replyAddress}.` : "Email sent to this address becomes a ticket, and your replies come from it."}
          action={<CopyButton text={address} />}
        >
          <span className="min-w-0 truncate">{address}</span>
        </ReadOnlyValue>
        <Field
          label="Sender name"
          fieldSize="app"
          id={`${id}-sender-name`}
          name="senderName"
          autoComplete="off"
          required
          value={senderName}
          onChange={(event) => setSenderName(event.target.value)}
          hint="The name customers see on your emails."
          error={changed("senderName") ? undefined : state.fieldErrors.senderName}
        />
        <Switch label='Show "Powered by ChatNow" on emails' name="poweredByOnEmails" checked={poweredBy} onChange={setPoweredBy} />
        <div>
          <SubmitButton inApp pending={pending} busyLabel="Saving">
            Save changes
          </SubmitButton>
        </div>
      </form>
      {children}
      {limit !== null && (
        <div className="mt-6 border-t border-line pt-5">
          <Notice tone="info">
            You can email customers {withCommas(limit)} times a day.{" "}
            <b className="font-semibold">{withCommas(usedToday)} used today.</b>
          </Notice>
        </div>
      )}
    </div>
  );
}
