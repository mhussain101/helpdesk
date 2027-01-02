"use client";
// The reply card on a request's page (#521, docs/DESIGN.md "The portal"). A refused reply keeps what was typed; a sent one empties the box.
import { useActionState, useRef } from "react";
import { TextAreaField } from "@/components/fields";
import { Form } from "@/components/form";
import { Card, SubmitButton } from "@/components/ui";
import { sendReplyAction, type ReplyState } from "@/features/portal/actions";

export function ReplyForm({ reference }: { reference: number }) {
  const form = useRef<HTMLFormElement>(null);
  async function send(prev: ReplyState, data: FormData): Promise<ReplyState> {
    const next = await sendReplyAction(String(reference), prev, data);
    // Gone when the page turned out to have no such request any more.
    const box = form.current?.elements.namedItem("reply") as HTMLTextAreaElement | undefined;
    if (!next.error && box) box.value = "";
    return next;
  }
  const [state, formAction, pending] = useActionState(send, { text: "" } satisfies ReplyState);

  return (
    <Card className="mt-6">
      <Form ref={form} action={formAction} answer={state} className="flex flex-col gap-4.5">
        <TextAreaField label="Your reply" name="reply" rows={4} required readOnly={pending} defaultValue={state.text} error={state.error} answer={state} />
        <SubmitButton pending={pending} busyLabel="Sending reply">
          Send reply
        </SubmitButton>
      </Form>
    </Card>
  );
}
