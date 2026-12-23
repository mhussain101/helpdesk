"use client";
// New customer (#82, docs/DESIGN.md "Side sheets"): the button in the Customers list header (and on the empty list)
// and the side sheet it opens, full screen on a phone: Email, Name (optional) and Phone (optional). Escape, Close and
// Cancel shut it and save nothing. After adding, the sheet shuts and the new customer's page opens, with them
// selected in the list.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useId, useRef, useState } from "react";
import { addCustomerAction, type NewCustomerState } from "@/features/customers/actions";
import { PhoneField, type PhoneCountry } from "./phone-field";
import { closeSheetOf, SideSheet } from "./side-sheet";
import { Field, linkClass, outlineButtonClass, smallButtonClass, SubmitButton } from "./ui";

export function NewCustomer({ countries, country }: { countries: PhoneCountry[]; country: string }) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  return (
    <>
      <button ref={button} type="button" onClick={() => setOpen(true)} className={smallButtonClass("primary")}>
        New customer
      </button>
      {open && (
        <SideSheet
          title="New customer"
          onClose={() => {
            setOpen(false);
            button.current?.focus();
          }}
        >
          <NewCustomerForm countries={countries} country={country} />
        </SideSheet>
      )}
    </>
  );
}

function NewCustomerForm({ countries, country }: { countries: PhoneCountry[]; country: string }) {
  // The page behind has fields of these names too: these need IDs of their own.
  const formId = useId();
  const [state, formAction, pending] = useActionState(addCustomerAction, {
    values: { email: "", name: "", country, number: "" },
    fieldErrors: {},
  } satisfies NewCustomerState);
  const form = useRef<HTMLFormElement>(null);
  const router = useRouter();

  // Added: shut the sheet and open their page. Refused: focus goes to the first bad field.
  useEffect(() => {
    if (!form.current) return;
    if (state.added) {
      closeSheetOf(form.current);
      router.push(`/customers/${state.added}`);
    } else form.current.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [state, router]);

  const emailError =
    state.sameEmail && state.fieldErrors.email ? (
      <>
        {state.fieldErrors.email}{" "}
        <Link href={`/customers/${state.sameEmail}`} className={linkClass} onClick={(event) => closeSheetOf(event.currentTarget)}>
          Open customer
        </Link>
      </>
    ) : (
      state.fieldErrors.email
    );

  return (
    <form ref={form} action={formAction} noValidate className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-1 flex-col gap-4.5 overflow-y-auto px-6 py-5">
        <Field
          label="Email"
          id={`${formId}-email`}
          name="email"
          type="email"
          inputMode="email"
          autoComplete="off"
          required
          defaultValue={state.values.email}
          error={emailError}
        />
        <Field
          label="Name"
          id={`${formId}-name`}
          name="name"
          autoComplete="off"
          badge={<span className="text-[13px] text-muted">Optional</span>}
          defaultValue={state.values.name}
          hint="Shown instead of the email when there is one."
          error={state.fieldErrors.name}
        />
        <PhoneField
          label="Phone"
          optional
          countries={countries}
          country={state.values.country}
          number={state.values.number}
          error={state.fieldErrors.number}
        />
      </div>
      {/* On a phone: Add customer full width, Cancel under it. */}
      <div className="flex shrink-0 flex-col gap-3 border-t border-line px-6 py-4 md:flex-row-reverse md:justify-start">
        <div className="md:w-44">
          <SubmitButton pending={pending} busyLabel="Adding customer">
            Add customer
          </SubmitButton>
        </div>
        <button type="button" onClick={(event) => closeSheetOf(event.currentTarget)} className={outlineButtonClass}>
          Cancel
        </button>
      </div>
    </form>
  );
}
