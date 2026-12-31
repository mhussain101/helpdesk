"use client";

import { useRef, useState, type KeyboardEvent } from "react";
import { correctEmail, predictEmail } from "@/features/auth/email-suggestion";
import { Field } from "./fields";
import { linkClass } from "./ui";
import { useFieldError, type FieldErrorProps } from "./use-field-error";

/**
 * An email box that helps with the part after the @ (D67, #46), never blocking a submit. While a provider's domain is
 * typed, the rest shows in grey inside the box: Tab, or the right arrow at the end, fills it in; Escape hides it.
 * A finished domain a letter or two off a provider shows "Did you mean gmail.com?" under the box, in place of the hint;
 * clicking it fixes it. name, and id if it needs to differ: for a page with another field called "email".
 */
export function EmailField({
  label,
  name = "email",
  id = name,
  defaultValue,
  error: given,
  answer,
  hint,
  disabled,
}: {
  label: string;
  name?: string;
  id?: string;
  defaultValue: string;
  hint?: string;
  disabled?: boolean;
} & FieldErrorProps) {
  const { error, changed } = useFieldError({ error: given, answer });
  const [value, setValue] = useState(defaultValue);
  const [caretAtEnd, setCaretAtEnd] = useState(true);
  // Escape hides the grey text until the next change.
  const [dismissed, setDismissed] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);

  const prediction = dismissed !== value && caretAtEnd ? predictEmail(value) : null;
  const correction = prediction ? null : correctEmail(value);

  // For a suggestion filled in, which the Field below can't hear: it hides the error itself for what is typed.
  function change(next: string) {
    changed();
    setValue(next);
    setDismissed(null);
  }

  function keyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (!prediction) return;
    const accept = (event.key === "Tab" && !event.shiftKey) || (event.key === "ArrowRight" && isCaretAtEnd(event.currentTarget));
    if (accept && !event.altKey && !event.ctrlKey && !event.metaKey) {
      event.preventDefault();
      change(value + prediction);
    } else if (event.key === "Escape") {
      event.preventDefault();
      setDismissed(value);
    }
  }

  return (
    <div className="flex flex-col gap-1.5">
      <Field
        ref={input}
        label={label}
        name={name}
        id={id}
        // Text with the email keyboard, not type="email": browsers give no cursor position in an email box, and the
        // grey text shows only while the cursor is at the end.
        type="text"
        inputMode="email"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        autoComplete="email"
        required
        disabled={disabled}
        value={value}
        onChange={(event) => {
          change(event.target.value);
          setCaretAtEnd(isCaretAtEnd(event.target));
        }}
        onKeyDown={keyDown}
        onSelect={(event) => setCaretAtEnd(isCaretAtEnd(event.currentTarget))}
        ghost={prediction ?? ""}
        live
        hint={
          correction ? (
            <>
              Did you mean{" "}
              <button
                type="button"
                className={`${linkClass} -my-1 py-1`}
                onClick={() => {
                  change(correction);
                  input.current?.focus();
                }}
              >
                {correction.slice(correction.lastIndexOf("@") + 1)}
              </button>
              ?
            </>
          ) : (
            hint
          )
        }
        error={error}
        answer={answer}
      />
      <p aria-live="polite" className="sr-only">
        {prediction && `${value}${prediction} suggested. Press Tab to accept.`}
      </p>
    </div>
  );
}

const isCaretAtEnd = (box: HTMLInputElement) => box.selectionStart === box.value.length && box.selectionEnd === box.value.length;
