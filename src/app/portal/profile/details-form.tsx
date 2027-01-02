"use client";
// "Your details" in Profile (#528, docs/DESIGN.md "The portal"): the customer's name, phone number and time zone. A refusal leaves the fields as they
// were typed.
import { useActionState, useState } from "react";
import { Field, labelClass } from "@/components/fields";
import { Form } from "@/components/form";
import { PhoneField, type PhoneCountry } from "@/components/phone-field";
import { TimezoneField } from "@/components/timezone-field";
import { Notice, SubmitButton } from "@/components/ui";
import { useThisVisit } from "@/components/use-this-visit";
import { useCustomerTimezone } from "@/components/use-timezone";
import type { OwnDetailsInput } from "@/features/customers/customers";
import { saveMyDetailsAction, type DetailsState } from "@/features/portal/actions";
import type { CustomerTimezones } from "@/features/portal/require-customer";

const same = (a: OwnDetailsInput, b: OwnDetailsInput) => a.name === b.name && a.country === b.country && a.number === b.number;

/** details: as they are stored. senderName: what the business's emails come from, "Acme Support". timezoneNames: the IANA names to offer. */
export function DetailsForm({
  details,
  email,
  senderName,
  countries,
  timezones,
  timezoneNames,
}: {
  details: OwnDetailsInput;
  email: string;
  senderName: string;
  countries: PhoneCountry[];
  timezones: CustomerTimezones;
  timezoneNames: string[];
}) {
  const [state, formAction, pending] = useActionState(saveMyDetailsAction, { values: { ...details, timezone: null }, fieldErrors: {}, saved: false } satisfies DetailsState);
  const answered = useThisVisit(state);
  const e = state.fieldErrors;

  // The fields are drawn again when what is stored has changed, as a page that Next kept would save its old values again. Not after a save of just what
  // was typed: the cursor stays where it is.
  const [typed, setTyped] = useState<OwnDetailsInput>(details);
  const [stored, setStored] = useState({ details, shown: state.values as OwnDetailsInput, drawn: 0 });
  if (!same(stored.details, details)) {
    setStored({ details, shown: details, drawn: same(typed, details) ? stored.drawn : stored.drawn + 1 });
    setTyped(details);
  }

  // The menu starts on the time zone the times are shown in. Only one picked here is saved as theirs (decision 528.1).
  const [picked, setPicked] = useState(state.values.timezone);
  const shownIn = useCustomerTimezone(timezones);
  const [chosen, setChosen] = useState(timezones.chosen);
  if (chosen !== timezones.chosen) {
    setChosen(timezones.chosen);
    setPicked(null);
  }

  return (
    <>
      {/* Always on the page, so a screen reader announces the message when it appears, each time. */}
      <div role="status">{state.saved && answered && !pending && <Notice tone="success">Saved.</Notice>}</div>
      <Form
        action={formAction}
        onSubmit={(event) => {
          const data = new FormData(event.currentTarget);
          const field = (name: string) => String(data.get(name) ?? "");
          setTyped({ name: field("name"), country: field("country"), number: field("number") });
        }}
        answer={state}
        className="flex flex-col gap-4.5"
      >
        <Field key={`name-${stored.drawn}`} label="Name" name="name" autoComplete="name" required defaultValue={stored.shown.name} error={e.name} answer={state} />
        <div role="group" aria-labelledby="email-label" aria-describedby="email-help" className="flex flex-col gap-1.5">
          <p id="email-label" className={labelClass}>
            Email
          </p>
          <p className="text-ink [overflow-wrap:anywhere]">{email}</p>
          <p id="email-help" className="text-[13px] text-muted [overflow-wrap:anywhere]">
            To change your email address, write to {senderName}.
          </p>
        </div>
        <PhoneField
          key={`phone-${stored.drawn}`}
          label="Phone (optional)"
          countries={countries}
          country={stored.shown.country}
          number={stored.shown.number}
          error={e.number}
          answer={state}
        />
        {/* What the menu started on, so that one picked before this script has loaded counts as picked too. */}
        <input type="hidden" name="timezoneStart" value={picked === null ? shownIn : ""} />
        <TimezoneField
          timezones={timezoneNames}
          value={picked ?? shownIn}
          onChange={setPicked}
          hint="Dates and times are shown in this timezone."
          error={e.timezone}
          answer={state}
        />
        <SubmitButton pending={pending} busyLabel="Saving">
          Save
        </SubmitButton>
      </Form>
    </>
  );
}
