"use client";
// "Change the sender name too?" (#153, docs/DESIGN.md "Dialogs"; owner, 25 Dec 2026): a new workspace name also changes a
// sender name made from it, so Save changes on the Workspace page asks before it saves either.
import type { SenderNameChange } from "@/features/settings/workspace-settings";
import { closeDialogOf, Dialog } from "./dialog";
import { Strong, SubmitButton, textButtonClass } from "./ui";

/** onClose: it was cancelled, so nothing is saved. */
export function RenameSenderDialog({
  from,
  to,
  pending,
  onProceed,
  onClose,
}: SenderNameChange & { pending: boolean; onProceed: () => void; onClose: () => void }) {
  return (
    <Dialog title="Change the sender name too?" busy={pending} onClose={onClose}>
      <p className="mb-5">
        The name customers see on your emails will also change, from <Strong>{from}</Strong> to <Strong>{to}</Strong>.
      </p>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          onProceed();
        }}
        className="flex items-center gap-3"
      >
        <SubmitButton inApp pending={pending} busyLabel="Saving">
          Proceed
        </SubmitButton>
        <button
          type="button"
          aria-disabled={pending || undefined}
          onClick={(event) => {
            if (!pending) closeDialogOf(event.currentTarget);
          }}
          className={textButtonClass}
        >
          Cancel
        </button>
      </form>
    </Dialog>
  );
}
