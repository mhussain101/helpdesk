"use client";
// "Reply to a sample ticket" (#90, baseline §1e): the side sheet the inbox opens once, straight after the owner
// finishes onboarding, full screen on a phone. The sample ticket's message, a reply box with Add reply, and Close and
// Open ticket at the foot. Add reply is an ordinary public reply, which sets the ticket Pending, then the ticket
// opens. Close, Escape and Open ticket add nothing. The server draws it while the cookie that asks for it is there
// (features/tickets/sample-sheet.ts); it opens only if it can take that cookie, so it opens once.
import { useRouter } from "next/navigation";
import { useId, useRef, useState, useSyncExternalStore, useTransition, type FormEvent, type ReactNode } from "react";
import { addMessageAction } from "@/features/tickets/actions";
import { takeSampleSheet } from "@/features/tickets/sample-sheet";
import { closeSheetOf, SideSheet } from "./side-sheet";
import { TextAreaField } from "./fields";
import { Button, ButtonLink, SubmitButton } from "./ui";

/**
 * Whether this sheet is the one to open. It asks the browser once, when it first appears on the page, and keeps the
 * answer: only the first to ask gets a yes, so a copy of the inbox the browser kept (Back) stays shut. The server's
 * answer is always no, so the sheet opens only once the page is live in the browser.
 */
function useAskedToOpen(id: string): boolean {
  const [store] = useState(() => {
    let answer: boolean | undefined;
    return {
      subscribe: () => {
        answer ??= takeSampleSheet(id);
        return () => {};
      },
      read: () => answer ?? false,
    };
  });
  return useSyncExternalStore(store.subscribe, store.read, () => false);
}

/** id: the sample ticket. children: its message, as the ticket's thread shows it. */
export function SampleReply({ id, children }: { id: string; children: ReactNode }) {
  const asked = useAskedToOpen(id);
  const [shut, setShut] = useState(false);
  const [text, setText] = useState("");
  // Goes as soon as the box is changed.
  const [error, setError] = useState<string>();
  const [saving, startSaving] = useTransition();
  // Set at the first press, before anything redraws, so a second press adds nothing.
  const sending = useRef(false);
  const box = useRef<HTMLTextAreaElement>(null);
  const fieldId = useId();
  const router = useRouter();
  const ticket = `/inbox/${id}`;

  if (!asked || shut) return null;

  const add = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (sending.current) return;
    sending.current = true;
    startSaving(async () => {
      let added = false;
      try {
        const result = await addMessageAction(id, { kind: "reply", body: text, status: "pending" });
        if (result.error) {
          setError(result.error);
          box.current?.focus();
          return;
        }
        added = true;
        // Shut before leaving: the browser keeps this page as it was, for Back.
        setShut(true);
        router.push(ticket);
      } finally {
        // Once added, the ticket is opening: nothing more is sent from here.
        if (!added) sending.current = false;
      }
    });
  };

  return (
    <SideSheet title="Reply to a sample ticket" onClose={() => setShut(true)}>
      <form onSubmit={add} noValidate className="flex min-h-0 flex-1 flex-col">
        <div className="flex flex-1 flex-col gap-4.5 overflow-y-auto px-6 py-5">
          <p className="text-[15px] text-ink">
            See how answering a customer works before real tickets come in. Write a reply and add it. Everything is saved on the ticket.
          </p>
          {children}
          <TextAreaField
            ref={box}
            label="Reply"
            id={`${fieldId}-reply`}
            name="reply"
            required
            value={text}
            readOnly={saving}
            onChange={(event) => {
              setText(event.currentTarget.value);
              setError(undefined);
            }}
            error={error}
          />
          <div className="md:w-44 md:self-end">
            <SubmitButton pending={saving} busyLabel="Adding reply">
              Add reply
            </SubmitButton>
          </div>
        </div>
        {/* On a phone: Open ticket full width, Close under it. */}
        <div className="flex shrink-0 flex-col gap-3 border-t border-line px-6 py-4 md:flex-row-reverse md:justify-start">
          <ButtonLink href={ticket} look="outline" onClick={() => setShut(true)}>
            Open ticket
          </ButtonLink>
          <Button look="outline" onClick={(event) => closeSheetOf(event.currentTarget)}>
            Close
          </Button>
        </div>
      </form>
    </SideSheet>
  );
}
