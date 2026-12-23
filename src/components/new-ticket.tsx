"use client";
// New ticket (#84, docs/DESIGN.md "Side sheets"): the button in the inbox list header (and on the empty inbox) and the
// side sheet it opens, full screen on a phone. Customer email, with "Known customer: Priya Shah" or, for a new one, a
// Customer name field; Subject; the Customer's message; Priority and Assignee side by side. Escape, Close and Cancel
// shut it and save nothing. After creating, the sheet shuts and the ticket opens. On a customer's page (#85) the button
// is an outline one, and the form opens with their email filled in and recognised.
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useId, useRef, useState } from "react";
import { createTicketAction, type NewTicketState } from "@/features/tickets/actions";
import { PRIORITY_LABELS } from "@/features/tickets/labels";
import { knownCustomerLine, useKnownCustomer } from "./known-customer";
import { closeSheetOf, SideSheet } from "./side-sheet";
import { Field, outlineButtonClass, SelectField, smallButtonClass, SubmitButton, TextAreaField } from "./ui";

export type NewTicketProps = {
  /** The workspace's staff, for the Assignee menu. */
  staff: { id: string; name: string }[];
  /** The signed-in staff member: the default assignee, and "Added by" in the message's help. */
  you: { id: string; name: string };
  /** On a customer's page: who the ticket is for. name: what they are called. */
  customer?: { id: string; name: string; email: string };
};

export function NewTicket(props: NewTicketProps) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  return (
    <>
      <button ref={button} type="button" onClick={() => setOpen(true)} className={smallButtonClass(props.customer ? "outline" : "primary")}>
        New ticket
      </button>
      {open && (
        <SideSheet
          title="New ticket"
          onClose={() => {
            setOpen(false);
            button.current?.focus();
          }}
        >
          <NewTicketForm {...props} />
        </SideSheet>
      )}
    </>
  );
}

function NewTicketForm({ staff, you, customer }: NewTicketProps) {
  // The page behind has fields of these names too: these need IDs of their own.
  const formId = useId();
  const [state, formAction, pending] = useActionState(createTicketAction, {
    values: { email: customer?.email ?? "", name: "", subject: "", message: "", priority: "normal", assignee: you.id },
    fieldErrors: {},
  } satisfies NewTicketState);
  const [email, setEmail] = useState(state.values.email);
  const known = useKnownCustomer(email, customer);
  const form = useRef<HTMLFormElement>(null);
  const router = useRouter();

  // Created: shut the sheet and open the ticket. Refused: focus goes to the first bad field.
  useEffect(() => {
    if (!form.current) return;
    if (state.created) {
      closeSheetOf(form.current);
      router.push(`/inbox/${state.created}`);
    } else form.current.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [state, router]);

  return (
    <form ref={form} action={formAction} noValidate className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-1 flex-col gap-4.5 overflow-y-auto px-6 py-5">
        <Field
          label="Customer email"
          id={`${formId}-email`}
          name="email"
          type="email"
          inputMode="email"
          autoComplete="off"
          required
          defaultValue={state.values.email}
          onChange={(event) => setEmail(event.currentTarget.value)}
          hint={knownCustomerLine(known, "New customer: they're added when you create the ticket.")}
          live
          // Once the email typed since is looked up, its answer replaces an earlier refusal.
          error={known === undefined ? state.fieldErrors.email : undefined}
        />
        {(known === null || state.fieldErrors.name) && (
          <Field
            label="Customer name"
            id={`${formId}-name`}
            name="name"
            autoComplete="off"
            badge={<span className="text-[13px] text-muted">Optional</span>}
            defaultValue={state.values.name}
            error={state.fieldErrors.name}
          />
        )}
        <Field
          label="Subject"
          id={`${formId}-subject`}
          name="subject"
          autoComplete="off"
          required
          defaultValue={state.values.subject}
          error={state.fieldErrors.subject}
        />
        <TextAreaField
          label="Customer's message"
          id={`${formId}-message`}
          name="message"
          required
          defaultValue={state.values.message}
          hint={`In their words. It shows as their message, marked "Added by ${you.name}".`}
          error={state.fieldErrors.message}
        />
        <div className="grid grid-cols-1 gap-4.5 sm:grid-cols-2 sm:gap-3">
          <SelectField
            label="Priority"
            id={`${formId}-priority`}
            name="priority"
            defaultValue={state.values.priority}
            options={Object.entries(PRIORITY_LABELS).map(([value, label]) => ({ value, label }))}
          />
          <SelectField
            label="Assignee"
            id={`${formId}-assignee`}
            name="assignee"
            defaultValue={state.values.assignee}
            options={[{ value: "", label: "Unassigned" }, ...staff.map((s) => ({ value: s.id, label: s.name }))]}
          />
        </div>
      </div>
      {/* On a phone: Create ticket full width, Cancel under it. */}
      <div className="flex shrink-0 flex-col gap-3 border-t border-line px-6 py-4 md:flex-row-reverse md:justify-start">
        <div className="md:w-44">
          <SubmitButton pending={pending} busyLabel="Creating ticket">
            Create ticket
          </SubmitButton>
        </div>
        <button type="button" onClick={(event) => closeSheetOf(event.currentTarget)} className={outlineButtonClass}>
          Cancel
        </button>
      </div>
    </form>
  );
}
