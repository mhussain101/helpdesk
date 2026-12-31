"use client";
// The web form (#144, docs/DESIGN.md "What customers see"). What is typed is saved as it is typed, for this tab only,
// and put back after a reload; a refused send leaves every field as it was, with focus on the first bad one, or its
// message at the top of the card in view (#145).
import { unstable_rethrow } from "next/navigation";
import { startTransition, useActionState, useEffect, useRef, useState, type FormEvent } from "react";
import { Field, TextAreaField } from "@/components/fields";
import { FilesField } from "@/components/files-field";
import { Card, Notice, SubmitButton } from "@/components/ui";
import { useChangedFields } from "@/components/use-changed-fields";
import { FORM_FILES_NOT_UPLOADED, formFileErrors } from "@/features/files/file-rules";
import { postFiles } from "@/features/files/post-file";
import { sendRequestAction, type RequestState } from "@/features/web-form/actions";
import type { BotCheckKind } from "@/features/web-form/bot-check";
import type { RequestInput } from "@/features/web-form/requests";
import { BotCheckBox } from "./bot-check-box";
import { markSending, readDraft, saveDraft } from "./contact-draft";

const blank: RequestInput = { firstName: "", surname: "", email: "", subject: "", message: "" };
const names = Object.keys(blank) as (keyof RequestInput)[];

const fieldOf = (form: HTMLFormElement, name: keyof RequestInput) => form.elements.namedItem(name) as HTMLInputElement | HTMLTextAreaElement;

/** subdomain: the workspace's, which the draft is kept under. box: the bot check's. */
export function ContactForm({ subdomain, box }: { subdomain: string; box: BotCheckKind }) {
  const [files, setFiles] = useState<File[]>([]);
  // With files a send is two: once the first has passed the bot check, they are uploaded, and the second sends the request (#199).
  async function send(prev: RequestState, data: FormData): Promise<RequestState> {
    data.set("files", JSON.stringify(files.map(({ name, size }) => ({ name, size }))));
    const { uploads, ...first } = await sendRequestAction(prev, data);
    if (!uploads) return first;
    const failed = { ...first, fieldErrors: { files: [FORM_FILES_NOT_UPLOADED] }, checks: first.checks + 1 };
    if (!(await postFiles(uploads.targets, files))) return failed;
    data.set("pass", uploads.pass);
    try {
      return await sendRequestAction(first, data);
    } catch (error) {
      // Sent: the next page opens by a throw. Else the connection went, as a phone's can during an upload: the files stay for another try.
      unstable_rethrow(error);
      return failed;
    }
  }
  const [state, formAction, pending] = useActionState(send, { values: blank, fieldErrors: {}, checks: 0 } satisfies RequestState);
  const { changed, onChange, change } = useChangedFields(state);
  const form = useRef<HTMLFormElement>(null);
  const problem = useRef<HTMLDivElement>(null);
  const typed = useRef(false);
  const e = state.fieldErrors;
  const errorOf = (name: keyof RequestInput | "botCheck") => (changed(name) ? undefined : e[name]);
  // What the server said of the files stands until they change.
  const [changedAfter, setChangedAfter] = useState<RequestState | null>(null);
  const wrongFiles = formFileErrors(files);
  const fileErrors = wrongFiles.length > 0 || changedAfter === state ? wrongFiles : (e.files ?? []);

  // On opening, and on coming back: Next keeps the page behind as it was, so once its request is sent it is emptied here.
  useEffect(() => {
    const draft = readDraft(subdomain);
    if (!draft && !typed.current) return;
    for (const name of names) fieldOf(form.current!, name).value = draft?.[name] ?? "";
    typed.current = draft !== null;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- only an effect knows that the page is shown again
    if (!draft) setFiles([]);
  }, [subdomain]);

  useEffect(() => {
    if (!state.problem && Object.keys(state.fieldErrors).length === 0) return;
    markSending(subdomain, false);
    if (state.problem) problem.current?.scrollIntoView({ block: "center" });
    else form.current?.querySelector<HTMLElement>('[aria-invalid="true"], [data-invalid]')?.focus();
  }, [state, subdomain]);

  function save() {
    typed.current = true;
    saveDraft(subdomain, Object.fromEntries(names.map((name) => [name, fieldOf(form.current!, name).value])) as RequestInput);
  }

  function changeFiles(next: File[]) {
    save();
    setFiles(next);
    setChangedAfter(state);
  }

  // Submitting through startTransition, not the form's own action, so nothing typed is cleared on a refusal.
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    save();
    markSending(subdomain, true);
    const data = new FormData(event.currentTarget);
    startTransition(() => formAction(data));
  }

  return (
    <Card className="mt-6 md:mt-7">
      <div ref={problem} role="alert">
        {state.problem && <Notice tone="danger">{state.problem}</Notice>}
      </div>
      <form ref={form} action={formAction} onSubmit={submit} onInput={save} onChange={onChange} className="flex flex-col gap-4.5" noValidate>
        <Field label="First name" name="firstName" autoComplete="given-name" required defaultValue={state.values.firstName} error={errorOf("firstName")} />
        <Field label="Surname" name="surname" autoComplete="family-name" required defaultValue={state.values.surname} error={errorOf("surname")} />
        <Field label="Email" name="email" type="email" inputMode="email" autoComplete="email" required defaultValue={state.values.email} error={errorOf("email")} />
        <Field label="Subject" name="subject" autoComplete="off" required defaultValue={state.values.subject} error={errorOf("subject")} />
        <TextAreaField label="Message" name="message" rows={5} required defaultValue={state.values.message} error={errorOf("message")} />
        <FilesField files={files} errors={fileErrors} sending={pending} onChange={changeFiles} />
        {/* The trap (#145): out of sight, and skipped by the keyboard and screen readers, so only a bot fills it in. */}
        <div aria-hidden="true" className="absolute left-[-9999px]">
          <label>
            Topic
            <input name="topic" type="text" tabIndex={-1} autoComplete="off" data-1p-ignore data-lpignore="true" />
          </label>
        </div>
        <BotCheckBox key={state.checks} box={box} error={errorOf("botCheck")} onTicked={() => change("botCheck")} />
        <SubmitButton pending={pending} busyLabel="Sending request">
          Send request
        </SubmitButton>
      </form>
    </Card>
  );
}
