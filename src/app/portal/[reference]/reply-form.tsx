"use client";
// The reply card on a request's page (#521, docs/DESIGN.md "The portal"). A refused reply keeps what was typed and its files; a sent one empties
// the box. Files upload as they are chosen (#523), as in the staff's reply box, and the reply waits for those that still do.
import { useActionState, useRef } from "react";
import { AttachButton, AttachedFiles, useAttachments } from "@/components/attachments";
import { TextAreaField } from "@/components/fields";
import { Form } from "@/components/form";
import { Card, SubmitButton } from "@/components/ui";
import { checkRequestUploadAction, sendReplyAction, startRequestUploadAction, type ReplyState } from "@/features/portal/actions";

export function ReplyForm({ reference: number }: { reference: number }) {
  const reference = String(number);
  const form = useRef<HTMLFormElement>(null);
  const attachButton = useRef<HTMLButtonElement>(null);
  const attachments = useAttachments({
    start: (asked, before) => startRequestUploadAction(reference, asked, before),
    check: (chosen) => checkRequestUploadAction(reference, chosen),
  });
  async function send(_prev: ReplyState, data: FormData): Promise<ReplyState> {
    const text = String(data.get("reply") ?? "");
    // With no text it is refused whatever its files, so that needn't wait for them.
    const files = text.trim() ? await attachments.ready() : [];
    // One couldn't be uploaded, which its own message says.
    if (!files) return { text };
    const next = await sendReplyAction(reference, files, data);
    if (next.fileErrors) attachments.refuse(next.fileErrors);
    if (next.fileErrors || next.error) return next;
    attachments.clear();
    // Gone when the page turned out to have no such request any more.
    const box = form.current?.elements.namedItem("reply") as HTMLTextAreaElement | undefined;
    if (box) box.value = "";
    return next;
  }
  const [state, formAction, pending] = useActionState(send, { text: "" } satisfies ReplyState);

  return (
    <Card className="mt-6">
      <Form ref={form} action={formAction} answer={state} className="flex flex-col gap-4.5">
        <TextAreaField label="Your reply" name="reply" rows={4} required readOnly={pending} defaultValue={state.text} error={state.error} answer={state} />
        <AttachedFiles attachments={attachments} button={attachButton} saving={pending} />
        <AttachButton attachments={attachments} button={attachButton} saving={pending} look="outline" className="self-start" />
        <SubmitButton pending={pending} busyLabel="Sending reply">
          Send reply
        </SubmitButton>
      </Form>
    </Card>
  );
}
