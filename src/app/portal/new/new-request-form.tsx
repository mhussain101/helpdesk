"use client";
// The form of a signed-in customer's new request (#522, docs/DESIGN.md "The portal"). A refused one leaves every field as it was, with focus on the
// first bad one, or its message at the top of the card in view. Its files upload once it is sent and the bot check has passed (#523); one that can't
// go is named and comes off, and the others stay.
import { unstable_rethrow } from "next/navigation";
import { useActionState, useEffect, useRef, useState } from "react";
import { BotCheckBox } from "@/components/bot-check-box";
import { Field, labelClass, TextAreaField } from "@/components/fields";
import { FilesField } from "@/components/files-field";
import { Form } from "@/components/form";
import { Card, Notice, SubmitButton } from "@/components/ui";
import { MESSAGE_FILES_HELP, notUploaded, sortChosen } from "@/features/files/file-rules";
import { postFiles } from "@/features/files/post-file";
import { sendNewRequestAction, type NewRequestState } from "@/features/portal/actions";
import type { BotCheckKind } from "@/features/web-form/bot-check";

/** from: who is signed in. Their name is their email when none is saved. senderName: what the business's emails come from, "Acme Support". */
type Props = { from: { name: string; email: string }; senderName: string; box: BotCheckKind };

/** Empty again once its request is sent: Next keeps the page behind as it was, for a next time. */
export function NewRequestForm(props: Props) {
  const [sent, setSent] = useState(0);
  return <OneRequest key={sent} {...props} onSent={setSent} />;
}

const initial: NewRequestState = { values: { cc: "", subject: "", message: "" }, fieldErrors: {}, checks: 0 };

/** With files a send is two, as on the web form: once the first has passed the bot check they are uploaded, and the second sends the request. */
async function sendWithFiles(prev: NewRequestState, data: FormData, files: File[]): Promise<NewRequestState> {
  data.set("files", JSON.stringify(files.map(({ name, size }) => ({ name, size }))));
  const { uploads, ...first } = await sendNewRequestAction(prev, data);
  if (!uploads) return first;
  const failed = { ...first, fieldErrors: { files: files.map(({ name }) => notUploaded(name)) }, checks: first.checks + 1 };
  if (!(await postFiles(uploads.targets, files))) return failed;
  data.set("pass", uploads.pass);
  try {
    return await sendNewRequestAction(first, data);
  } catch (error) {
    // Sent: its page opens by a throw. Else the connection went: the files stay for another try.
    unstable_rethrow(error);
    return failed;
  }
}

function OneRequest({ from, senderName, box, onSent }: Props & { onSent: (count: (sent: number) => number) => void }) {
  const [files, setFiles] = useState<File[]>([]);
  /** What was last said of them, as they were chosen or by the server: a new object each time. */
  const [said, setSaid] = useState<{ errors: string[] }>({ errors: [] });
  async function send(prev: NewRequestState, data: FormData): Promise<NewRequestState> {
    const next = await sendWithFiles(prev, data, files);
    setSaid({ errors: next.fieldErrors.files ?? [] });
    if (next.takeOff) setFiles(files.filter((_, i) => !next.takeOff!.includes(i)));
    return next;
  }
  const [state, formAction, pending] = useActionState(send, initial);
  const problem = useRef<HTMLDivElement>(null);
  const sending = useRef(false);
  const e = state.fieldErrors;

  useEffect(() => {
    // An answer on this page is a refusal: a request that was sent opens another page.
    sending.current = false;
    if (state.problem) problem.current?.scrollIntoView({ block: "center" });
  }, [state]);

  useEffect(
    () => () => {
      if (sending.current) onSent((sent) => sent + 1);
    },
    [onSent],
  );

  return (
    <Card className="mt-6 md:mt-7">
      <div ref={problem} role="alert">
        {state.problem && <Notice tone="danger">{state.problem}</Notice>}
      </div>
      <Form action={formAction} onSubmit={() => void (sending.current = true)} answer={state} className="flex flex-col gap-4.5">
        <div role="group" aria-labelledby="from-label" className="flex flex-col gap-1.5">
          <p id="from-label" className={labelClass}>
            From
          </p>
          <p className="text-ink [overflow-wrap:anywhere]">
            {from.name}
            {from.name !== from.email && <span className="block text-sm text-muted">{from.email}</span>}
          </p>
        </div>
        <Field
          label="CC (optional)"
          name="cc"
          inputMode="email"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          hint={`They get ${senderName}'s replies by email. Separate addresses with commas.`}
          defaultValue={state.values.cc}
          error={e.cc}
          answer={state}
        />
        <Field label="Subject" name="subject" autoComplete="off" required defaultValue={state.values.subject} error={e.subject} answer={state} />
        <TextAreaField label="Message" name="message" rows={5} required defaultValue={state.values.message} error={e.message} answer={state} />
        <FilesField
          label="Files (optional)"
          hint={MESSAGE_FILES_HELP}
          files={files}
          errors={said.errors}
          answer={said}
          sending={pending}
          onChange={(chosen) => {
            const { taken, errors } = sortChosen(chosen);
            setFiles(taken);
            setSaid({ errors });
          }}
        />
        <BotCheckBox key={state.checks} box={box} refusal={e.botCheck} />
        <SubmitButton pending={pending} busyLabel="Sending request">
          Send request
        </SubmitButton>
      </Form>
    </Card>
  );
}
