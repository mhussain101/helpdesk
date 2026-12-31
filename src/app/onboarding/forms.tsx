"use client";

import { startTransition, useActionState, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { PhoneField, type PhoneCountry } from "@/components/phone-field";
import { Field } from "@/components/fields";
import { Button, ButtonLink, SubmitButton } from "@/components/ui";
import {
  saveNameAction,
  savePhoneAction,
  saveTeamSizeAction,
  type NameState,
  type PhoneState,
} from "@/features/onboarding/actions";

/**
 * A step's form. Refused: the cursor goes to the first bad field (D61, D62), nothing typed is lost, and a field's message goes
 * as soon as that field is changed (docs/decisions.md 103). changed: whether the field of this name was, since the last answer.
 */
function useStep<State>(action: (previous: Awaited<State>, data: FormData) => Promise<State>, initial: Awaited<State>) {
  const [state, formAction, pending] = useActionState(action, initial);
  const [changes, setChanges] = useState<{ since: Awaited<State>; names: string[] }>({ since: initial, names: [] });
  const names = changes.since === state ? changes.names : [];

  const form = useRef<HTMLFormElement>(null);
  useEffect(() => form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(), [state]);

  return {
    state,
    pending,
    formAction,
    changed: (name: string) => names.includes(name),
    formProps: {
      ref: form,
      action: formAction,
      // Submitting through startTransition, not the form's own action, so nothing typed is cleared on a refusal.
      onSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        startTransition(() => formAction(data));
      },
      onChange(event: FormEvent<HTMLFormElement>) {
        const { name } = event.target as HTMLInputElement | HTMLSelectElement;
        if (!names.includes(name)) setChanges({ since: state, names: [...names, name] });
      },
      className: "flex flex-col gap-4.5",
      noValidate: true,
    },
  };
}

/**
 * Back, any other buttons (beside), then the step's primary button (children), in one row. Under 375 px (in rem, so also with
 * larger text) the primary one has a row to itself: the longest of its words, "Opening your inbox", need it.
 */
function Buttons({ back, beside, children }: { back?: string; beside?: ReactNode; children: ReactNode }) {
  return (
    <div className="mt-2 flex flex-wrap gap-3">
      {back && (
        <ButtonLink href={back} look="outline" className="shrink-0">
          Back
        </ButtonLink>
      )}
      {beside}
      <div className="flex-1 max-[23.4rem]:basis-full">{children}</div>
    </div>
  );
}

export function NameForm({ firstName, surname }: { firstName: string; surname: string }) {
  const { state, pending, changed, formProps } = useStep<NameState>(saveNameAction, { values: { firstName, surname }, fieldErrors: {} });
  return (
    <form {...formProps}>
      <Field
        label="First name"
        name="firstName"
        autoComplete="given-name"
        required
        defaultValue={state.values.firstName}
        error={changed("firstName") ? undefined : state.fieldErrors.firstName}
      />
      <Field
        label="Surname"
        name="surname"
        autoComplete="family-name"
        required
        defaultValue={state.values.surname}
        error={changed("surname") ? undefined : state.fieldErrors.surname}
      />
      <Buttons>
        <SubmitButton pending={pending} busyLabel="Saving">
          Next
        </SubmitButton>
      </Buttons>
    </form>
  );
}

export function PhoneForm({
  back,
  countries,
  country,
  number,
}: {
  back: string;
  countries: PhoneCountry[];
  country: string;
  number: string;
}) {
  const { state, formAction, pending, changed, formProps } = useStep<PhoneState>(savePhoneAction, { values: { country, number } });
  return (
    <>
      <form {...formProps}>
        <PhoneField
          optional
          countries={countries}
          country={state.values.country}
          number={state.values.number}
          error={changed("number") || changed("country") ? undefined : state.error}
        />
        <Buttons
          back={back}
          beside={
            // Skip belongs to its own form below, so Enter in the number field means Next.
            <Button type="submit" form="skip-phone" look="outline" unavailable={pending} className="shrink-0">
              Skip
            </Button>
          }
        >
          <SubmitButton pending={pending} busyLabel="Saving">
            Next
          </SubmitButton>
        </Buttons>
      </form>
      <form id="skip-phone" action={formAction} hidden>
        <input type="hidden" name="intent" value="skip" />
      </form>
    </>
  );
}

export function TeamSizeForm({
  back,
  sizes,
  chosen,
}: {
  back: string;
  sizes: { value: string; label: string }[];
  chosen: string | null;
}) {
  const [size, setSize] = useState(chosen ?? "");
  return (
    <form action={saveTeamSizeAction} className="flex flex-col gap-4.5">
      <fieldset>
        <legend className="sr-only">Team size</legend>
        <div className="flex flex-wrap gap-2.5">
          {sizes.map((option) => (
            <label key={option.value} className="relative">
              <input
                type="radio"
                name="teamSize"
                value={option.value}
                checked={size === option.value}
                onChange={() => setSize(option.value)}
                className="peer absolute inset-0 z-10 cursor-pointer appearance-none rounded-full opacity-0"
              />
              <span className="inline-flex h-11.5 min-w-16 cursor-pointer items-center justify-center rounded-full border-[1.5px] border-field-border bg-surface px-5 text-base font-semibold text-ink peer-checked:border-2 peer-checked:border-accent-text peer-checked:bg-selected-row peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent-text">
                {option.label}
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <Buttons back={back}>
        <GoToInbox waiting={!size} />
      </Buttons>
    </form>
  );
}

function GoToInbox({ waiting }: { waiting: boolean }) {
  const { pending } = useFormStatus();
  return (
    <SubmitButton pending={pending} busyLabel="Opening your inbox" waiting={waiting}>
      Go to your inbox
    </SubmitButton>
  );
}
