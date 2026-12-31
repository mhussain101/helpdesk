"use client";
// The form of "Your details" (#202, docs/DESIGN.md "What customers see in 3b"): only what is missing, and nothing saved.
import { startTransition, useActionState, useEffect, useRef, type FormEvent } from "react";
import { Field } from "@/components/fields";
import { PhoneField, type PhoneCountry } from "@/components/phone-field";
import { SubmitButton } from "@/components/ui";
import { useChangedFields } from "@/components/use-changed-fields";
import { saveDetailsAction, type DetailsState } from "@/features/details-request/actions";

export function DetailsForm({ token, asksName, countries, country }: { token: string; asksName: boolean; countries: PhoneCountry[]; country: string }) {
  const [state, formAction, pending] = useActionState(saveDetailsAction, {
    values: { name: "", country, number: "" },
    fieldErrors: {},
  } satisfies DetailsState);
  const { changed, onChange } = useChangedFields(state);
  const form = useRef<HTMLFormElement>(null);

  // A refused save puts focus on the first bad field.
  useEffect(() => form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(), [state]);

  // Submitting through startTransition, not the form's own action, so nothing typed is cleared on a refusal, nor the country.
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startTransition(() => formAction(data));
  }

  return (
    <form ref={form} action={formAction} onSubmit={submit} onChange={onChange} className="mt-5 flex flex-col gap-5" noValidate>
      {/* Not bound to the action: a bound one never finishes drawing the page after a press before its script has loaded. */}
      <input type="hidden" name="token" value={token} />
      {asksName && <Field label="Your name" name="name" autoComplete="name" required defaultValue={state.values.name} error={changed("name") ? undefined : state.fieldErrors.name} />}
      <PhoneField
        countries={countries}
        country={state.values.country}
        number={state.values.number}
        error={changed("number") || changed("country") ? undefined : state.fieldErrors.number}
        hint="In case our emails don't reach you, we'll call or message you instead."
      />
      <SubmitButton pending={pending} busyLabel="Saving">
        Save details
      </SubmitButton>
    </form>
  );
}
