"use client";
// Who a reply goes to (#192, docs/DESIGN.md "CCs"): the reply box's first line, "To Tom Baker CC", each CC a chip with a
// button that removes them, then Add CC, which opens a field in the row's place under the chips. Both save at once. It is
// inside the composer's form, so the field is no form of its own: Enter in it adds the CC and never sends the reply.
import { useEffect, useId, useRef, useState, useTransition, type KeyboardEvent } from "react";
import { addCcAction, removeCcAction } from "@/features/tickets/actions";
import { CcChip, type ShownCc } from "./cc-chip";
import { Field } from "./fields";
import { Icon, plusIcon } from "./icon";
import { knownCustomerLine, useKnownCustomer } from "./known-customer";
import { Button } from "./ui";

export function CcRow({ ticketId, customer, ccs }: { ticketId: string; customer: string; ccs: ShownCc[] }) {
  const [adding, setAdding] = useState(false);
  const [removing, startRemoving] = useTransition();
  const row = useRef<HTMLDivElement>(null);
  const addButton = useRef<HTMLButtonElement>(null);
  const backToButton = useRef(false);

  // After adding or cancelling, the cursor goes back to Add CC.
  useEffect(() => {
    if (!adding && backToButton.current) {
      backToButton.current = false;
      addButton.current?.focus();
    }
  }, [adding]);

  const remove = (id: string) => {
    if (removing) return;
    startRemoving(async () => {
      await removeCcAction(ticketId, id);
      // Its button goes with the chip: on to Add CC, or its field when that is open.
      (addButton.current ?? row.current?.querySelector("input"))?.focus();
    });
  };

  return (
    <div ref={row} className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 text-[13px]">
        <span className="text-muted">To</span>
        <span className="min-w-0 font-semibold text-ink [overflow-wrap:anywhere]">{customer}</span>
        {ccs.length > 0 && (
          <>
            <span className="text-muted">CC</span>
            <ul role="list" aria-label="CCs" className="contents">
              {ccs.map((cc) => (
                <CcChip key={cc.id} cc={cc} onRemove={() => remove(cc.id)} />
              ))}
            </ul>
          </>
        )}
        {!adding && (
          <Button ref={addButton} look="text" onClick={() => setAdding(true)} className="gap-1">
            <Icon path={plusIcon} className="size-4" />
            Add CC
          </Button>
        )}
      </div>
      {adding && (
        <AddCc
          ticketId={ticketId}
          onDone={() => {
            backToButton.current = true;
            setAdding(false);
          }}
        />
      )}
    </div>
  );
}

/** "CC's email", with who has it as it is typed. Escape or Cancel shuts it. */
function AddCc({ ticketId, onDone }: { ticketId: string; onDone: () => void }) {
  const [email, setEmail] = useState("");
  const [refusal, setRefusal] = useState<{ error: string }>();
  const [saving, startSaving] = useTransition();
  const known = useKnownCustomer(email);
  const field = useRef<HTMLInputElement>(null);
  const id = useId();

  useEffect(() => field.current?.focus(), []);
  // Refused: back to the field.
  useEffect(() => {
    if (refusal) field.current?.focus();
  }, [refusal]);

  const add = () => {
    if (saving) return;
    startSaving(async () => {
      const { error } = await addCcAction(ticketId, email);
      if (error) setRefusal({ error });
      else onDone();
    });
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Escape") {
      event.preventDefault();
      onDone();
    }
  };

  return (
    <div onKeyDown={onKeyDown} className="flex gap-2 max-md:flex-col md:items-start">
      <div className="min-w-0 md:max-w-90 md:flex-1">
        <Field
          ref={field}
          label="CC's email"
          name={`${id}-email`}
          type="email"
          inputMode="email"
          autoComplete="off"
          fieldSize="app"
          value={email}
          readOnly={saving}
          onChange={(event) => {
            setEmail(event.currentTarget.value);
            setRefusal(undefined);
          }}
          onKeyDown={(event) => {
            if (event.key !== "Enter") return;
            // Not the composer's own Enter, which sends the reply.
            event.preventDefault();
            add();
          }}
          hint={knownCustomerLine(known, "New customer: they're added when you add the CC.")}
          live
          error={refusal?.error}
        />
      </div>
      {/* On the box's line, under the height of its label; under it all on a phone. */}
      <div className="flex shrink-0 items-center gap-2 md:pt-6.5">
        <Button look="primary" size="app" busy={saving} busyLabel="Adding CC" onClick={add}>
          Add CC
        </Button>
        <Button look="text" onClick={onDone}>
          Cancel
        </Button>
      </div>
    </div>
  );
}
