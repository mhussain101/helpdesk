"use client";
// Who is asking (#88, docs/DESIGN.md "Customer panel and customer page"): the open ticket's customer, their other
// tickets, Open customer and Change customer. From 1280 px it is a pane beside the ticket (inbox-screen.tsx);
// narrower, a button in the ticket's header opens it in a side sheet, full screen on a phone. The email has no Send
// email menu here, so replies go through the ticket (baseline §1f).
import { useEffect, useId, useRef, useState, useTransition, type FormEvent, type KeyboardEvent, type MouseEvent } from "react";
import { changeCustomerAction } from "@/features/tickets/actions";
import { isSampleCustomer } from "@/features/customers/sample-customer";
import type { DetailsAsk } from "@/features/details-request/details-request";
import type { CustomerErrors } from "@/features/tickets/tickets";
import { AskForDetails } from "./ask-for-details";
import { SuspendedPill } from "./customer-suspension";
import { TicketList, type ShownTicket } from "./customer-tickets";
import { knownCustomerLine, useKnownCustomer } from "./known-customer";
import { closeSheetOf, SideSheet } from "./side-sheet";
import { CheckboxField, Field } from "./fields";
import { Button, ButtonLink } from "./ui";
import { useChangedFields } from "./use-changed-fields";

export type CustomerPanelProps = {
  ticketId: string;
  /** name: what they are called, their email when they have no name. phone: as it is read, or none. */
  customer: { id: string; name: string; email: string; phone: string | null; suspended: boolean };
  /** "Ask for details" (#202), or null when they can't be asked. */
  ask: DetailsAsk | null;
  /**
   * The box "Keep Tom Baker copied in as a CC" (#194): null when the customer can't be a CC. ccs: the ticket's CCs' customer
   * IDs. full: it has as many as it can, so there is room only when the new customer is one of them.
   */
  keepAsCc: { full: boolean; ccs: string[] } | null;
  others: ShownTicket[];
};

/** "Customer" in the ticket's header under 1280 px ("Customer: Priya Shah", full width, on a phone), and its sheet. */
export function CustomerButton(props: CustomerPanelProps) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  return (
    <div className="xl:hidden">
      <Button ref={button} look="outline" size="small" aria-haspopup="dialog" onClick={() => setOpen(true)} className="max-md:w-full">
        <span className="max-md:hidden">Customer</span>
        <span className="truncate leading-normal md:hidden">Customer: {props.customer.name}</span>
      </Button>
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

/**
 * For the panel's links: Next keeps the page they leave, hidden, and a sheet left open there would block the page they open
 * (#385). In the pane there is no sheet to shut.
 */
const shutSheet = (event: MouseEvent<HTMLAnchorElement>) => closeSheetOf(event.currentTarget);

/** What the pane and the sheet both show under their "Customer" title. */
export function CustomerPanel({ ticketId, customer, ask, keepAsCc, others }: CustomerPanelProps) {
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
        <ChangeCustomerForm ticketId={ticketId} old={customer.name} keepAsCc={keepAsCc} onDone={stopChanging} />
      ) : (
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-1 text-sm text-ink [overflow-wrap:anywhere]">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <h3 className="min-w-0 text-base font-semibold">{customer.name}</h3>
              {customer.suspended && <SuspendedPill />}
            </div>
            {customer.email !== customer.name && <p>{customer.email}</p>}
            {customer.phone && <p>{customer.phone}</p>}
          </div>
          {ask && <AskForDetails key={customer.id} customerId={customer.id} ask={ask} />}
          <div className="flex flex-wrap gap-2 *:flex-auto">
            <ButtonLink href={`/customers/${customer.id}`} look="outline" size="small" onClick={shutSheet}>
              Open customer
            </ButtonLink>
            <Button ref={changeButton} look="outline" size="small" onClick={() => setChanging(true)}>
              Change customer
            </Button>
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
        <TicketList tickets={others} onOpen={shutSheet} />
      )}
    </section>
  );
}

/** Change customer, in place of the customer's details: by email, as New ticket asks for one. old: what the ticket's customer is called. Escape or Cancel leaves it. */
function ChangeCustomerForm({ ticketId, old, keepAsCc, onDone }: { ticketId: string; old: string; onDone: () => void } & Pick<CustomerPanelProps, "keepAsCc">) {
  const [email, setEmail] = useState("");
  const [errors, setErrors] = useState<CustomerErrors>({});
  const { changed, onChange } = useChangedFields(errors);
  const [keeps, setKeeps] = useState(true);
  const [saving, startSaving] = useTransition();
  const known = useKnownCustomer(email);
  // No ticket of the sample customer's has CCs.
  const offersCc = keepAsCc !== null && !isSampleCustomer(email.trim()) && (!keepAsCc.full || (known != null && keepAsCc.ccs.includes(known.id)));
  const form = useRef<HTMLFormElement>(null);
  // New ticket's fields can be on the page at the same time: these need names (and so IDs) of their own.
  const id = useId();
  const fields = { email: `${id}-email`, name: `${id}-name`, keeps: `${id}-keeps` };

  useEffect(() => form.current?.querySelector("input")?.focus(), []);
  // Refused: focus goes to the first bad field.
  useEffect(() => form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(), [errors]);

  const save = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving) return;
    const name = String(new FormData(event.currentTarget).get(fields.name) ?? "");
    startSaving(async () => {
      const result = await changeCustomerAction(ticketId, known ? { customerId: known.id } : { email, name }, offersCc ? keeps : undefined);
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
    <form ref={form} onSubmit={save} onChange={onChange} onKeyDown={cancelOnEscape} noValidate className="flex flex-col gap-4.5">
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
        error={changed(fields.email) ? undefined : errors.email}
      />
      {(known === null || (known === undefined && errors.name)) && (
        <Field
          label="Customer name"
          name={fields.name}
          autoComplete="off"
          required
          error={changed(fields.name) ? undefined : errors.name}
        />
      )}
      {offersCc && (
        <CheckboxField
          label={`Keep ${old} copied in as a CC`}
          name={fields.keeps}
          checked={keeps}
          onChange={(event) => setKeeps(event.currentTarget.checked)}
        />
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" look="primary" size="small" busy={saving} busyLabel="Changing customer">
          Change customer
        </Button>
        <Button look="text" onClick={onDone}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
