"use client";
// "Your details" (#81, baseline §1e): the side sheet the avatar menu (More on a phone) opens, to change your first
// name, surname and phone with onboarding's fields, rules and errors, and
// to switch on the emails about tickets (#154). The email isn't editable here. One sheet for
// the whole frame, so it stays open whichever of the rail and the bottom bar is on screen.
import { createContext, startTransition, useActionState, useContext, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { saveDetailsAction, type DetailsState, type DetailsValues } from "@/features/your-details/actions";
import { PhoneField, type PhoneCountry } from "./phone-field";
import { closeSheetOf, SideSheet } from "./side-sheet";
import { Switch } from "./switch";
import { Field } from "./fields";
import { Button, SubmitButton } from "./ui";
import { useChangedFields } from "./use-changed-fields";

/** Opens the sheet; when it shuts, focus goes back to `returnTo` (the avatar or More), as the menu's own items do. */
const OpenDetails = createContext<(returnTo: HTMLElement | null) => void>(() => {});

export const useOpenDetails = () => useContext(OpenDetails);

export function YourDetails({
  details,
  countries,
  children,
}: {
  /** What the form opens with: the saved names and switch, and the saved phone's own country (else the visitor's). */
  details: DetailsValues;
  countries: PhoneCountry[];
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const returnTo = useRef<HTMLElement | null>(null);
  const openDetails = (element: HTMLElement | null) => {
    returnTo.current = element;
    setOpen(true);
  };
  // Focus goes back once the sheet is gone: while it is open, the page behind it can't take focus.
  useEffect(() => {
    if (!open) returnTo.current?.focus();
  }, [open]);
  return (
    <OpenDetails.Provider value={openDetails}>
      {children}
      {open && (
        <SideSheet title="Your details" onClose={() => setOpen(false)}>
          <DetailsForm details={details} countries={countries} />
        </SideSheet>
      )}
    </OpenDetails.Provider>
  );
}

function DetailsForm({ details, countries }: { details: DetailsValues; countries: PhoneCountry[] }) {
  const [state, formAction, pending] = useActionState(saveDetailsAction, {
    values: details,
    fieldErrors: {},
    saved: false,
  } satisfies DetailsState);
  const { changed, onChange } = useChangedFields(state);
  const [ticketEmails, setTicketEmails] = useState(details.ticketEmails);
  const form = useRef<HTMLFormElement>(null);

  // A refused save puts focus on the first bad field; a saved one shuts the sheet.
  useEffect(() => {
    if (!form.current) return;
    if (state.saved) closeSheetOf(form.current);
    else form.current.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [state]);

  // Submitting through startTransition, not the form's own action, which puts the switch and the country back after a refusal.
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startTransition(() => formAction(data));
  }

  return (
    <form ref={form} action={formAction} onSubmit={submit} onChange={onChange} noValidate className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-1 flex-col gap-4.5 overflow-y-auto px-6 py-5">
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
        <PhoneField
          optional
          countries={countries}
          country={state.values.country}
          number={state.values.number}
          error={changed("number") || changed("country") ? undefined : state.fieldErrors.number}
        />
        <Switch label="Email me about new tickets and customer replies" name="ticketEmails" checked={ticketEmails} onChange={setTicketEmails} />
      </div>
      {/* On a phone: Save changes full width, Cancel under it. */}
      <div className="flex shrink-0 flex-col gap-3 border-t border-line px-6 py-4 md:flex-row-reverse md:justify-start">
        <div className="md:w-44">
          <SubmitButton pending={pending} busyLabel="Saving">
            Save changes
          </SubmitButton>
        </div>
        <Button look="outline" onClick={(event) => closeSheetOf(event.currentTarget)}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
