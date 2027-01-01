"use client";
// The form that every form in the app is (#455, docs/DESIGN.md "Forms", D61 and D62): after a refusal the cursor goes to the first bad field, and
// nothing typed is lost. A plain <form> anywhere else fails npm run check.
import { useEffect, useImperativeHandle, useRef, useTransition, type ComponentProps, type FormEvent, type RefObject } from "react";

/**
 * What the last send was answered: the same object that the fields get (use-field-error.ts), a new one for each answer, or undefined before the first.
 * "no-refusals": no field of this form is ever refused, as in Sign out.
 */
type Answer = object | undefined | "no-refusals";

// The names are what tsc shows a form that leaves one out.
interface SentByItsAction {
  /** Gets what is in the form: useActionState's, or a server action. */
  action: (data: FormData) => void | Promise<void>;
  /** Before the action, for a form that has something else to do as it is sent. */
  onSubmit?: (event: FormEvent<HTMLFormElement>) => void;
}
interface SentByItself {
  action?: undefined;
  /** For a form that keeps its own text and calls its action itself. */
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}

/** What a part of a form that is sent by itself is marked with, so that the form around it leaves it alone. */
const PART = "data-form-part";

/**
 * After each new answer: empties the field with this name, then puts the cursor in the first field marked as refused, in the order on the page. With
 * none marked it stays where it is.
 */
function useAnswer(root: RefObject<HTMLElement | null>, answer: Answer, emptied?: string) {
  const last = useRef<Answer | null>(null);
  useEffect(() => {
    // Not when Next shows a page again that it kept: that is no new answer.
    if (last.current === answer) return;
    const opening = last.current === null;
    last.current = answer;
    const all = (selector: string) => [...(root.current?.querySelectorAll<HTMLElement>(selector) ?? [])];
    for (const field of all("input")) if (!opening && field instanceof HTMLInputElement && field.name === emptied) field.value = "";
    all('[aria-invalid="true"], [data-invalid]')
      .find((field) => field.closest(`[${PART}]`) === root.current?.closest(`[${PART}]`))
      ?.focus();
  }, [root, answer, emptied]);
}

/**
 * emptied: the name of a text field that is emptied by each answer. Only sign-in's password is. The field must keep its own text, without a `value`.
 * The browser's own checks are off, as the app says what is wrong under each field.
 */
export function Form({
  action,
  onSubmit,
  answer,
  emptied,
  ref,
  ...form
}: { answer: Answer; emptied?: string } & (SentByItsAction | SentByItself) & Omit<ComponentProps<"form">, "action" | "onSubmit" | "noValidate">) {
  const element = useRef<HTMLFormElement>(null);
  useImperativeHandle(ref, () => element.current!);
  const [, start] = useTransition();
  useAnswer(element, answer, emptied);

  return (
    <form
      {...form}
      ref={element}
      // For a press before the page's script has loaded. After that it is sent below: React empties a form that it sends itself.
      action={action}
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit?.(event);
        if (!action) return;
        const data = new FormData(event.currentTarget);
        start(() => action(data));
      }}
      noValidate
    />
  );
}

/**
 * Fields with a button of their own inside another form, where a page can't have a second one, such as Add CC in the reply box. The cursor goes to
 * them after their own answers only, and the form around them passes them by after its own.
 */
export function FormPart({ answer, ...part }: { answer: Answer } & Omit<ComponentProps<"div">, "ref">) {
  const element = useRef<HTMLDivElement>(null);
  useAnswer(element, answer);
  return <div {...part} {...{ [PART]: "" }} ref={element} />;
}
