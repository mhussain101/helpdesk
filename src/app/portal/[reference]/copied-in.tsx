"use client";
// "Copied in" on a request's page, with "Add someone" beside it (#524, docs/DESIGN.md "The portal"), which puts a field in the line's place. Nothing
// here takes anyone off: a customer only adds.
import { useActionState, useEffect, useRef, useState } from "react";
import { Field } from "@/components/fields";
import { Form } from "@/components/form";
import { Button } from "@/components/ui";
import { addSomeoneAction, type AddSomeoneState } from "@/features/portal/actions";

/** copiedIn: the addresses of its CCs. senderName: whose replies they get, "Acme Support". */
export function CopiedIn({ reference, copiedIn, senderName }: { reference: number; copiedIn: string[]; senderName: string }) {
  const [adding, setAdding] = useState(false);
  const addButton = useRef<HTMLButtonElement>(null);
  const backToButton = useRef(false);

  // After adding or cancelling, the cursor goes back to Add someone.
  useEffect(() => {
    if (adding || !backToButton.current) return;
    backToButton.current = false;
    addButton.current?.focus();
  }, [adding]);

  if (adding) {
    return (
      <AddSomeone
        reference={reference}
        senderName={senderName}
        onDone={() => {
          backToButton.current = true;
          setAdding(false);
        }}
      />
    );
  }
  return (
    <div className="mt-1.5 flex max-w-115 flex-wrap items-center justify-center gap-x-1 gap-y-1.5 text-sm text-ink">
      {copiedIn.length > 0 && <p className="min-w-0 text-center [overflow-wrap:anywhere]">Copied in: {copiedIn.join(", ")}</p>}
      <Button ref={addButton} look="text" onClick={() => setAdding(true)}>
        Add someone
      </Button>
    </div>
  );
}

/** Escape or Cancel shuts it, except while it saves, and so does an address that is added. */
function AddSomeone({ reference, senderName, onDone }: { reference: number; senderName: string; onDone: () => void }) {
  const field = useRef<HTMLInputElement>(null);
  async function add(prev: AddSomeoneState, data: FormData): Promise<AddSomeoneState> {
    const next = await addSomeoneAction(String(reference), prev, data);
    if (!next.error) onDone();
    return next;
  }
  const [state, formAction, pending] = useActionState(add, { email: "" } satisfies AddSomeoneState);

  useEffect(() => field.current?.focus(), []);

  return (
    <Form
      action={formAction}
      answer={state}
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        event.preventDefault();
        if (!pending) onDone();
      }}
      className="mt-4 flex w-full max-w-115 flex-col gap-2.5"
    >
      <Field
        ref={field}
        label="Email address"
        name="email"
        type="email"
        inputMode="email"
        autoComplete="off"
        required
        readOnly={pending}
        hint={`They'll get ${senderName}'s replies by email. They won't see this page.`}
        defaultValue={state.email}
        error={state.error}
        answer={state}
      />
      <div className="flex items-center gap-2">
        <Button type="submit" look="primary" size="field" busy={pending} busyLabel="Adding">
          Add
        </Button>
        <Button look="text" unavailable={pending} onClick={onDone}>
          Cancel
        </Button>
      </div>
    </Form>
  );
}
