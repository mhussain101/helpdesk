"use client";

import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import { PhoneField, type PhoneCountry } from "@/components/phone-field";
import { Field } from "@/components/fields";
import { ButtonLink, outlineButtonClass, SubmitButton } from "@/components/ui";
import {
  saveNameAction,
  savePhoneAction,
  saveTeamSizeAction,
  type NameState,
  type PhoneState,
} from "@/features/onboarding/actions";

/** Back, any other buttons, then the step's primary button, in one row. */
function Buttons({ back, children }: { back?: string; children: React.ReactNode }) {
  return (
    <div className="mt-2 flex gap-3">
      {back && (
        <ButtonLink href={back} variant="outline" className="shrink-0">
          Back
        </ButtonLink>
      )}
      {children}
    </div>
  );
}

export function NameForm({ firstName, surname }: { firstName: string; surname: string }) {
  const [state, formAction, pending] = useActionState(saveNameAction, {
    values: { firstName, surname },
    fieldErrors: {},
  } satisfies NameState);
  return (
    <form action={formAction} className="flex flex-col gap-4.5" noValidate>
      <Field
        label="First name"
        name="firstName"
        autoComplete="given-name"
        required
        defaultValue={state.values.firstName}
        error={state.fieldErrors.firstName}
      />
      <Field
        label="Surname"
        name="surname"
        autoComplete="family-name"
        required
        defaultValue={state.values.surname}
        error={state.fieldErrors.surname}
      />
      <Buttons>
        <div className="flex-1">
          <SubmitButton pending={pending} busyLabel="Saving">
            Next
          </SubmitButton>
        </div>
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
  const [state, formAction, pending] = useActionState(savePhoneAction, { values: { country, number } } satisfies PhoneState);
  return (
    <>
      <form action={formAction} className="flex flex-col gap-4.5" noValidate>
        <PhoneField optional countries={countries} country={state.values.country} number={state.values.number} error={state.error} />
        <Buttons back={back}>
          {/* Skip belongs to its own form below, so Enter in the number field means Next. */}
          <button
            type="submit"
            form="skip-phone"
            onClick={(event) => {
              if (pending) event.preventDefault();
            }}
            className={`${outlineButtonClass} shrink-0`}
          >
            Skip
          </button>
          <div className="flex-1">
            <SubmitButton pending={pending} busyLabel="Saving">
              Next
            </SubmitButton>
          </div>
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
        <div className="flex-1">
          <GoToInbox waiting={!size} />
        </div>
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
