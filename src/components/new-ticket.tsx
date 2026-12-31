"use client";
// New ticket (#84, docs/DESIGN.md "Side sheets"): the button in the inbox list header (and on the empty inbox) and the
// side sheet it opens, full screen on a phone. Customer email, with "Known customer: Priya Shah" or, for a new one, a
// Customer name field; Subject; the Customer's message; Priority and Assignee side by side. Escape, Close and Cancel
// shut it and save nothing. After creating, the sheet shuts and the ticket opens. On a customer's page (#85) the button
// is an outline one, and the form opens with their email filled in and recognised. Files (#195) go on the customer's message.
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useId, useRef, useState } from "react";
import { createTicketAction, type NewTicketState } from "@/features/tickets/actions";
import { PRIORITY_LABELS } from "@/features/tickets/labels";
import { newTicketValues } from "@/features/tickets/new-ticket-values";
import { AttachButton, AttachedFiles, useAttachments, useFileDrop } from "./attachments";
import { knownCustomerLine, useKnownCustomer } from "./known-customer";
import { closeSheetOf, SideSheet } from "./side-sheet";
import { Field, SelectField, TextAreaField } from "./fields";
import { Button, SubmitButton } from "./ui";
import { useChangedFields } from "./use-changed-fields";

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
      <Button ref={button} look={props.customer ? "outline" : "primary"} size="small" onClick={() => setOpen(true)}>
        New ticket
      </Button>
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
  const attachments = useAttachments();
  const attachButton = useRef<HTMLButtonElement>(null);
  const create = async (prev: NewTicketState, formData: FormData): Promise<NewTicketState> => {
    const files = await attachments.ready();
    if (!files) return { values: newTicketValues(formData), fieldErrors: {} };
    const next = await createTicketAction(prev, formData, files);
    if (next.fileErrors) attachments.refuse(next.fileErrors);
    return next;
  };
  const [state, formAction, pending] = useActionState(create, {
    values: { email: customer?.email ?? "", name: "", subject: "", message: "", priority: "normal", assignee: you.id },
    fieldErrors: {},
  } satisfies NewTicketState);
  const { changed, onChange } = useChangedFields(state);
  /** The field's message, until the field is changed. */
  const errorOf = (name: keyof NewTicketState["fieldErrors"]) => (changed(name) ? undefined : state.fieldErrors[name]);
  const [email, setEmail] = useState(state.values.email);
  const known = useKnownCustomer(email, customer);
  const drop = useFileDrop(attachments, pending);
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
    <form ref={form} action={formAction} onChange={onChange} {...drop.form} noValidate className="flex min-h-0 flex-1 flex-col">
      <div className="relative flex flex-1 flex-col gap-4.5 overflow-y-auto px-6 py-5">
        <Field
          label="Customer email"
          id={`${formId}-email`}
          name="email"
          type="email"
          inputMode="email"
          autoComplete="off"
          required
          readOnly={pending}
          defaultValue={state.values.email}
          onChange={(event) => setEmail(event.currentTarget.value)}
          hint={knownCustomerLine(known, "New customer: they're added when you create the ticket.")}
          live
          error={errorOf("email")}
        />
        {(known === null || (known === undefined && state.fieldErrors.name)) && (
          <Field
            label="Customer name"
            id={`${formId}-name`}
            name="name"
            autoComplete="off"
            required
            readOnly={pending}
            defaultValue={state.values.name}
            error={errorOf("name")}
          />
        )}
        <Field
          label="Subject"
          id={`${formId}-subject`}
          name="subject"
          autoComplete="off"
          required
          readOnly={pending}
          defaultValue={state.values.subject}
          error={errorOf("subject")}
        />
        <TextAreaField
          label="Customer's message"
          id={`${formId}-message`}
          name="message"
          required
          defaultValue={state.values.message}
          hint={`In their words. It shows as their message, marked "Added by ${you.name}".`}
          error={errorOf("message")}
          readOnly={pending}
          dropping={drop.dropping}
          onPaste={drop.paste}
        />
        <div className="-mt-2 flex flex-col gap-2">
          <AttachButton attachments={attachments} button={attachButton} saving={pending} className="-ml-2 self-start" />
          <AttachedFiles attachments={attachments} button={attachButton} saving={pending} />
        </div>
        <div className="grid grid-cols-1 gap-4.5 sm:grid-cols-2 sm:gap-3">
          <SelectField
            label="Priority"
            id={`${formId}-priority`}
            name="priority"
            disabled={pending}
            defaultValue={state.values.priority}
            options={Object.entries(PRIORITY_LABELS).map(([value, label]) => ({ value, label }))}
          />
          <SelectField
            label="Assignee"
            id={`${formId}-assignee`}
            name="assignee"
            disabled={pending}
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
        <Button look="outline" onClick={(event) => closeSheetOf(event.currentTarget)}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
