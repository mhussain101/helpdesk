"use client";
// Who is asking (#88, docs/DESIGN.md "Customer panel and customer page"): the open ticket's customer, their other
// tickets, Open customer and Change customer. From 1280 px it is a pane beside the ticket (inbox-screen.tsx);
// narrower, a button in the ticket's header opens it in a side sheet, full screen on a phone. The email has no Send
// email menu here, so replies go through the ticket (baseline §1f).
import Link from "next/link";
import { useEffect, useId, useRef, useState, useTransition, type FormEvent, type KeyboardEvent } from "react";
import { changeCustomerAction } from "@/features/tickets/actions";
import type { TicketStatus } from "@/features/tickets/labels";
import type { CustomerErrors } from "@/features/tickets/tickets";
import { knownCustomerLine, useKnownCustomer } from "./known-customer";
import { SideSheet } from "./side-sheet";
import { StatusBadge } from "./ticket-marks";
import { Field, smallButtonClass, textButtonClass } from "./ui";

export type CustomerPanelProps = {
  ticketId: string;
  /** name: what they are called, their email when they have no name. phone: as it is read, or none. */
  customer: { id: string; name: string; email: string; phone: string | null };
  /** updated: as the inbox writes it, and for <time>. */
  others: { id: string; number: number; subject: string; status: TicketStatus; updated: { text: string; iso: string } }[];
};

/** "Customer" in the ticket's header under 1280 px ("Customer: Priya Shah", full width, on a phone), and its sheet. */
export function CustomerButton(props: CustomerPanelProps) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  return (
    <div className="xl:hidden">
      <button
        ref={button}
        type="button"
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
        className={`${smallButtonClass("outline")} max-md:w-full`}
      >
        <span className="max-md:hidden">Customer</span>
        <span className="truncate leading-normal md:hidden">Customer: {props.customer.name}</span>
      </button>
      {open && (
        <SideSheet
          title="Customer"
          onClose={() => {
            setOpen(false);
            button.current?.focus();
          }}
        >
          <CustomerPanel {...props} />
        </SideSheet>
      )}
    </div>
  );
}

/** What the pane and the sheet both show under their "Customer" title. */
export function CustomerPanel({ ticketId, customer, others }: CustomerPanelProps) {
  const [changing, setChanging] = useState(false);
  const changeButton = useRef<HTMLButtonElement>(null);
  const backToButton = useRef(false);

  // After changing or cancelling, the cursor goes back to Change customer.
  useEffect(() => {
    if (!changing && backToButton.current) {
      backToButton.current = false;
      changeButton.current?.focus();
    }
  }, [changing]);
  const stopChanging = () => {
    backToButton.current = true;
    setChanging(false);
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto px-4 py-4 max-xl:px-6 max-xl:py-5">
      {changing ? (
        <ChangeCustomerForm ticketId={ticketId} onDone={stopChanging} />
      ) : (
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-1 text-sm text-ink [overflow-wrap:anywhere]">
            <h3 className="text-base font-semibold">{customer.name}</h3>
            {customer.email !== customer.name && <p>{customer.email}</p>}
            {customer.phone && <p>{customer.phone}</p>}
          </div>
          <div className="flex flex-wrap gap-2 *:flex-auto">
            <Link href={`/customers/${customer.id}`} className={smallButtonClass("outline")}>
              Open customer
            </Link>
            <button ref={changeButton} type="button" onClick={() => setChanging(true)} className={smallButtonClass("outline")}>
              Change customer
            </button>
          </div>
        </div>
      )}
      <OtherTickets others={others} />
    </div>
  );
}

function OtherTickets({ others }: Pick<CustomerPanelProps, "others">) {
  const titleId = useId();
  return (
    <section aria-labelledby={titleId} className="flex flex-col gap-1 border-t border-line pt-4">
      <h3 id={titleId} className="text-sm font-semibold text-ink">
        Other tickets
      </h3>
      {others.length === 0 ? (
        <p className="text-sm text-muted">No other tickets</p>
      ) : (
        <ul className="divide-y divide-line">
          {others.map((other) => (
            <li key={other.id}>
              <Link
                href={`/inbox/${other.id}`}
                className="flex min-h-11 flex-col gap-1 rounded-sm py-2.5 hover:bg-selected-row focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent-text"
              >
                <span className="truncate text-sm font-semibold text-ink">{other.subject}</span>
                <span className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                  <span className="text-[13px] text-muted">
                    #{other.number} · <time dateTime={other.updated.iso}>{other.updated.text}</time>
                  </span>
                  <StatusBadge status={other.status} />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Change customer, in place of the customer's details: by email, as New ticket asks for one. Escape or Cancel leaves it. */
function ChangeCustomerForm({ ticketId, onDone }: { ticketId: string; onDone: () => void }) {
  const [email, setEmail] = useState("");
  const [errors, setErrors] = useState<CustomerErrors>({});
  const [saving, startSaving] = useTransition();
  const known = useKnownCustomer(email);
  const form = useRef<HTMLFormElement>(null);
  // New ticket's fields can be on the page at the same time: these need names (and so IDs) of their own.
  const id = useId();
  const fields = { email: `${id}-email`, name: `${id}-name` };

  useEffect(() => form.current?.querySelector("input")?.focus(), []);
  // Refused: focus goes to the first bad field.
  useEffect(() => form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(), [errors]);

  const save = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving) return;
    const name = String(new FormData(event.currentTarget).get(fields.name) ?? "");
    startSaving(async () => {
      const result = await changeCustomerAction(ticketId, known ? { customerId: known.id } : { email, name });
      if (result.fieldErrors) setErrors(result.fieldErrors);
      else onDone();
    });
  };
  // Handled here, so in the side sheet it leaves the form and not the sheet.
  const cancelOnEscape = (event: KeyboardEvent) => {
    if (event.key === "Escape") {
      event.preventDefault();
      onDone();
    }
  };

  return (
    <form ref={form} onSubmit={save} onKeyDown={cancelOnEscape} noValidate className="flex flex-col gap-4.5">
      <h3 className="text-base font-semibold text-ink">Change customer</h3>
      <Field
        label="Customer email"
        name={fields.email}
        type="email"
        inputMode="email"
        autoComplete="off"
        required
        value={email}
        onChange={(event) => setEmail(event.currentTarget.value)}
        hint={knownCustomerLine(known, "New customer: they're added when you change the customer.")}
        live
        // Once the email typed since is looked up, its answer replaces an earlier refusal.
        error={known === undefined ? errors.email : undefined}
      />
      {(known === null || errors.name) && (
        <Field
          label="Customer name"
          name={fields.name}
          autoComplete="off"
          badge={<span className="text-[13px] text-muted">Optional</span>}
          error={errors.name}
        />
      )}
      <div className="flex flex-wrap items-center gap-2">
        <button type="submit" aria-disabled={saving || undefined} className={smallButtonClass("primary")}>
          <span aria-live="polite">{saving ? "Changing customer" : "Change customer"}</span>
        </button>
        <button type="button" onClick={onDone} className={textButtonClass}>
          Cancel
        </button>
      </div>
    </form>
  );
}
