"use client";

import { useActionState, useState, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { PhoneField, type PhoneCountry } from "@/components/phone-field";
import { Field } from "@/components/fields";
import { Form } from "@/components/form";
import { Button, ButtonLink, SubmitButton } from "@/components/ui";
import {
  saveNameAction,
  savePhoneAction,
  saveTeamSizeAction,
  type NameState,
  type PhoneState,
} from "@/features/onboarding/actions";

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
  const [state, formAction, pending] = useActionState(saveNameAction, { values: { firstName, surname }, fieldErrors: {} } satisfies NameState);
  return (
    <Form action={formAction} answer={state} className="flex flex-col gap-4.5">
      <Field
        label="First name"
        name="firstName"
        autoComplete="given-name"
        required
        defaultValue={state.values.firstName}
        error={state.fieldErrors.firstName}
        answer={state}
      />
      <Field
        label="Surname"
        name="surname"
        autoComplete="family-name"
        required
        defaultValue={state.values.surname}
        error={state.fieldErrors.surname}
        answer={state}
      />
      <Buttons>
        <SubmitButton pending={pending} busyLabel="Saving">
          Next
        </SubmitButton>
      </Buttons>
    </Form>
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
      <Form action={formAction} answer={state} className="flex flex-col gap-4.5">
        <PhoneField
          optional
          countries={countries}
          country={state.values.country}
          number={state.values.number}
          error={state.error}
          answer={state}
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
      </Form>
      <Form id="skip-phone" action={formAction} answer="no-refusals" hidden>
        <input type="hidden" name="intent" value="skip" />
      </Form>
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
    <Form action={saveTeamSizeAction} answer="no-refusals" className="flex flex-col gap-4.5">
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
    </Form>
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
