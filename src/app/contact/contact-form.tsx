"use client";
// The web form (#144, docs/DESIGN.md "What customers see"). What is typed is saved as it is typed, for this tab only,
// and put back after a reload; a refused send leaves every field as it was, with focus on the first bad one, or its
// message at the top of the card in view (#145).
import { startTransition, useActionState, useEffect, useRef, type FormEvent } from "react";
import { Field, TextAreaField } from "@/components/fields";
import { Card, Notice, SubmitButton } from "@/components/ui";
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
  const [state, formAction, pending] = useActionState(sendRequestAction, { values: blank, fieldErrors: {}, checks: 0 } satisfies RequestState);
  const form = useRef<HTMLFormElement>(null);
  const problem = useRef<HTMLDivElement>(null);
  const typed = useRef(false);
  const e = state.fieldErrors;

  // On opening, and on coming back: Next keeps the page behind as it was, so once its request is sent it is emptied here.
  useEffect(() => {
    const draft = readDraft(subdomain);
    if (!draft && !typed.current) return;
    for (const name of names) fieldOf(form.current!, name).value = draft?.[name] ?? "";
    typed.current = draft !== null;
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
      <form ref={form} action={formAction} onSubmit={submit} onInput={save} className="flex flex-col gap-4.5" noValidate>
        <Field label="First name" name="firstName" autoComplete="given-name" required defaultValue={state.values.firstName} error={e.firstName} />
        <Field label="Surname" name="surname" autoComplete="family-name" required defaultValue={state.values.surname} error={e.surname} />
        <Field label="Email" name="email" type="email" inputMode="email" autoComplete="email" required defaultValue={state.values.email} error={e.email} />
        <Field label="Subject" name="subject" autoComplete="off" required defaultValue={state.values.subject} error={e.subject} />
        <TextAreaField label="Message" name="message" rows={5} required defaultValue={state.values.message} error={e.message} />
        {/* The trap (#145): out of sight, and skipped by the keyboard and screen readers, so only a bot fills it in. */}
        <div aria-hidden="true" className="absolute left-[-9999px]">
          <label>
            Topic
            <input name="topic" type="text" tabIndex={-1} autoComplete="off" data-1p-ignore data-lpignore="true" />
          </label>
        </div>
        <BotCheckBox key={state.checks} box={box} error={e.botCheck} />
        <SubmitButton pending={pending} busyLabel="Sending request">
          Send request
        </SubmitButton>
      </form>
    </Card>
  );
}
