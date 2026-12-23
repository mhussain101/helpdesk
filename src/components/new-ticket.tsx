"use client";
// New ticket (#84, docs/DESIGN.md "Side sheets"): the button in the inbox list header (and on the empty inbox) and the
// side sheet it opens, full screen on a phone. Customer email, with "Known customer: Priya Shah" or, for a new one, a
// Customer name field; Subject; the Customer's message; Priority and Assignee side by side. Escape, Close and Cancel
// shut it and save nothing. After creating, the sheet shuts and the ticket opens.
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useRef, useState } from "react";
import { createTicketAction, knownCustomerAction, type NewTicketState } from "@/features/tickets/actions";
import { PRIORITY_LABELS } from "@/features/tickets/labels";
import { closeSheetOf, SideSheet } from "./side-sheet";
import { Field, outlineButtonClass, SelectField, smallButtonClass, SubmitButton, TextAreaField } from "./ui";

export type NewTicketProps = {
  /** The workspace's staff, for the Assignee menu. */
  staff: { id: string; name: string }[];
  /** The signed-in staff member: the default assignee, and "Added by" in the message's help. */
  you: { id: string; name: string };
};

export function NewTicket(props: NewTicketProps) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  return (
    <>
      <button ref={button} type="button" onClick={() => setOpen(true)} className={smallButtonClass("primary")}>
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

const looksLikeEmail = (text: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text.trim());

/** Whose email this is as it's typed: undefined until it looks like an email, null for a new customer. */
function useKnownCustomer(email: string) {
  const [known, setKnown] = useState<{ email: string; customer: { name: string } | null }>();
  useEffect(() => {
    if (!looksLikeEmail(email)) return;
    let current = true;
    const timer = setTimeout(async () => {
      const customer = await knownCustomerAction(email);
      if (current) setKnown({ email, customer });
    }, 250);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [email]);
  // An answer for an email no longer in the field counts for nothing.
  return known && known.email === email ? known.customer : undefined;
}

function NewTicketForm({ staff, you }: NewTicketProps) {
  const [state, formAction, pending] = useActionState(createTicketAction, {
    values: { email: "", name: "", subject: "", message: "", priority: "normal", assignee: you.id },
    fieldErrors: {},
  } satisfies NewTicketState);
  const [email, setEmail] = useState(state.values.email);
  const known = useKnownCustomer(email);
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

  const customerLine =
    known === undefined ? undefined : known ? (
      <span className="text-success">
        Known customer: <strong className="font-semibold">{known.name}</strong>
      </span>
    ) : (
      "New customer: they're added when you create the ticket."
    );

  return (
    <form ref={form} action={formAction} noValidate className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-1 flex-col gap-4.5 overflow-y-auto px-6 py-5">
        <Field
          label="Customer email"
          name="email"
          type="email"
          inputMode="email"
          autoComplete="off"
          required
          defaultValue={state.values.email}
          onChange={(event) => setEmail(event.currentTarget.value)}
          hint={customerLine}
          live
          // Once the email typed since is looked up, its answer replaces an earlier refusal.
          error={known === undefined ? state.fieldErrors.email : undefined}
        />
        {(known === null || state.fieldErrors.name) && (
          <Field
            label="Customer name"
            name="name"
            autoComplete="off"
            badge={<span className="text-[13px] text-muted">Optional</span>}
            defaultValue={state.values.name}
            error={state.fieldErrors.name}
          />
        )}
        <Field label="Subject" name="subject" autoComplete="off" required defaultValue={state.values.subject} error={state.fieldErrors.subject} />
        <TextAreaField
          label="Customer's message"
          name="message"
          required
          defaultValue={state.values.message}
          hint={`In their words. It shows as their message, marked "Added by ${you.name}".`}
          error={state.fieldErrors.message}
        />
        <div className="grid grid-cols-1 gap-4.5 sm:grid-cols-2 sm:gap-3">
          <SelectField
            label="Priority"
            name="priority"
            defaultValue={state.values.priority}
            options={Object.entries(PRIORITY_LABELS).map(([value, label]) => ({ value, label }))}
          />
          <SelectField
            label="Assignee"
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
