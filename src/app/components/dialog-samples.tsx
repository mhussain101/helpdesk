"use client";
// The "Dialogs and sheets" part of /components (#224): each opened by its button. Save changes is busy for 2 seconds,
// saves nothing, then shuts it.
import { useEffect, useRef, useState } from "react";
import { closeDialogOf, Dialog } from "@/components/dialog";
import { Field } from "@/components/fields";
import { Form } from "@/components/form";
import { closeSheetOf, SideSheet } from "@/components/side-sheet";
import { Button, SubmitButton } from "@/components/ui";
import { ComponentSamples, Sample, SampleSection } from "./samples";

const BUSY_FOR_MS = 2_000;

export function DialogSamples() {
  return (
    <SampleSection title="Dialogs and sheets">
      <ComponentSamples name="Dialog">
        <Sample caption="Normal">
          <DialogSample />
        </Sample>
      </ComponentSamples>
      <ComponentSamples name="SideSheet">
        <Sample caption="Normal">
          <SideSheetSample />
        </Sample>
      </ComponentSamples>
    </SampleSection>
  );
}

/** What both samples do: open, be busy for 2 seconds, shut, and put focus back on the button that opened them. */
function useSample() {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (!busy) return;
    const timer = setTimeout(() => form.current?.closest("dialog")?.close(), BUSY_FOR_MS);
    return () => clearTimeout(timer);
  }, [busy]);
  return {
    open,
    busy,
    form,
    opener: { ref: button, onClick: () => setOpen(true) },
    save: () => setBusy(true),
    onClose: () => {
      setOpen(false);
      setBusy(false);
      button.current?.focus();
    },
  };
}

function DialogSample() {
  const { open, busy, form, opener, save, onClose } = useSample();
  return (
    <>
      <Button {...opener} look="outline" size="small" className="self-start">
        Open dialog
      </Button>
      {open && (
        <Dialog title="Dialog" busy={busy} onClose={onClose}>
          <p className="mb-5">This is a dialog.</p>
          <Form ref={form} onSubmit={save} answer="no-refusals" className="flex flex-col gap-5">
            <Field label="Text" name="dialog-text" fieldSize="app" />
            <div className="flex items-center gap-3">
              <SubmitButton inApp pending={busy} busyLabel="Saving">
                Save changes
              </SubmitButton>
              <Button look="text" unavailable={busy} onClick={(event) => closeDialogOf(event.currentTarget)}>
                Cancel
              </Button>
            </div>
          </Form>
        </Dialog>
      )}
    </>
  );
}

function SideSheetSample() {
  const { open, busy, form, opener, save, onClose } = useSample();
  return (
    <>
      <Button {...opener} look="outline" size="small" className="self-start">
        Open side sheet
      </Button>
      {open && (
        <SideSheet title="Side sheet" onClose={onClose}>
          <Form ref={form} onSubmit={save} answer="no-refusals" className="flex min-h-0 flex-1 flex-col">
            <div className="flex flex-1 flex-col gap-4.5 overflow-y-auto px-6 py-5">
              <p className="text-[15px]">This is a side sheet.</p>
              <Field label="Text" name="sheet-text" />
            </div>
            <div className="flex shrink-0 flex-col gap-3 border-t border-line px-6 py-4 md:flex-row-reverse md:justify-start">
              <div className="md:w-44">
                <SubmitButton pending={busy} busyLabel="Saving">
                  Save changes
                </SubmitButton>
              </div>
              <Button look="outline" onClick={(event) => closeSheetOf(event.currentTarget)}>
                Cancel
              </Button>
            </div>
          </Form>
        </SideSheet>
      )}
    </>
  );
}
