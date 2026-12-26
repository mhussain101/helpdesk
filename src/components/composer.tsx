"use client";
// The composer (#87, docs/DESIGN.md "The open ticket"), pinned under the thread: Reply or Internal note, the text box,
// and the one button that sends. The two can't be confused (WS-03): each has its own icon, words and button, and a
// note turns the box the note colour. A reply also sets a status; a note has no status menu. Switching keeps the text.
import { useEffect, useId, useRef, useState, useTransition, type FormEvent } from "react";
import { addMessageAction } from "@/features/tickets/actions";
import { STATUS_LABELS, statusChoices, type TicketStatus } from "@/features/tickets/labels";
import { DAILY_EMAIL_LIMIT } from "@/features/workspace-mail/daily-limit";
import { alertIcon, envelopeIcon, Icon, lockIcon } from "./icon";
import { SelectField, TextAreaField } from "./fields";
import { smallButtonClass } from "./ui";

const replyIcon = "M9 7l-5 5 5 5M4 12h10a6 6 0 0 1 6 6v1";

const kinds = [
  { kind: "reply", label: "Reply", icon: replyIcon },
  { kind: "note", label: "Internal note", icon: lockIcon },
] as const;

/**
 * threadId: the thread's element; after adding, its newest entry (latest) is scrolled into view. emailTo: the address a reply is emailed to (#142), or null for the sample customer, who is never emailed. limitUsed: today's emails are used up (#143), so a reply is saved but not sent. suspended: the customer's name when they are suspended (#185), so a reply is saved but not sent; else null. Give each ticket its own composer (key), so no draft moves to another ticket.
 */
export function Composer({
  id,
  status,
  emailTo,
  limitUsed,
  suspended,
  threadId,
  latest,
}: {
  id: string;
  status: TicketStatus;
  emailTo: string | null;
  limitUsed: boolean;
  suspended: string | null;
  threadId: string;
  latest: string;
}) {
  const [kind, setKind] = useState<"reply" | "note">("reply");
  const [text, setText] = useState("");
  const [chosen, setChosen] = useState<TicketStatus>("pending");
  const [error, setError] = useState<string>();
  const [saving, startSaving] = useTransition();
  // Set at the first press, before anything redraws, so a second press adds nothing.
  const sending = useRef(false);
  const box = useRef<HTMLTextAreaElement>(null);
  const added = useRef(false);
  const fieldId = useId();
  useKeyboardRoom();

  useEffect(() => {
    if (!added.current) return;
    added.current = false;
    document.getElementById(threadId)?.lastElementChild?.scrollIntoView({ block: "end" });
  }, [latest, threadId]);

  const note = kind === "note";
  const warn = (limitUsed || suspended !== null) && emailTo !== null;
  const choices = statusChoices(status);
  // New chosen here, then the ticket left New: back to the default.
  const setTo = choices.includes(chosen) ? chosen : "pending";

  const add = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (sending.current) return;
    sending.current = true;
    startSaving(async () => {
      try {
        const result = await addMessageAction(id, note ? { kind, body: text } : { kind, body: text, status: setTo });
        if (result.error) {
          setError(result.error);
          box.current?.focus();
          return;
        }
        added.current = true;
        setError(undefined);
        setText("");
        setChosen("pending");
      } finally {
        sending.current = false;
      }
    });
  };

  return (
    <form onSubmit={add} noValidate aria-label="Add to this ticket" className="flex shrink-0 flex-col gap-2.5 border-t border-line px-4 py-3 md:px-6 md:py-4">
      <fieldset disabled={saving} className="flex self-start rounded-full border-[1.5px] border-field-border p-0.5 max-md:self-stretch">
        <legend className="sr-only">Write a reply or an internal note</legend>
        {kinds.map((choice) => (
          <label
            key={choice.kind}
            className={`relative inline-flex h-8 cursor-pointer items-center justify-center gap-1.5 rounded-full px-3.5 text-sm leading-none font-semibold has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent-text max-md:h-11 max-md:flex-1 ${
              choice.kind !== kind ? "text-muted hover:text-ink" : note ? "bg-note-fill text-note-text" : "bg-selected-row text-accent-text"
            }`}
          >
            <input
              type="radio"
              name="kind"
              value={choice.kind}
              checked={choice.kind === kind}
              onChange={() => {
                setKind(choice.kind);
                setError(undefined);
              }}
              className="absolute inset-0 cursor-pointer appearance-none rounded-full outline-none"
            />
            <Icon path={choice.icon} className="size-4" />
            {choice.label}
          </label>
        ))}
      </fieldset>
      <TextAreaField
        ref={box}
        label={note ? "Your internal note" : "Your reply"}
        id={`${fieldId}-text`}
        name="body"
        look={kind}
        value={text}
        readOnly={saving}
        onChange={(event) => setText(event.currentTarget.value)}
        error={error}
      />
      <div className="flex flex-wrap items-center justify-end gap-x-4 gap-y-2.5">
        {!note && (
          <SelectField
            label="Then set status to"
            id={`${fieldId}-status`}
            name="status"
            fieldSize="menu"
            labelPlace="across"
            options={choices.map((value) => ({ value, label: STATUS_LABELS[value] }))}
            value={setTo}
            disabled={saving}
            onChange={(event) => setChosen(event.currentTarget.value as TicketStatus)}
          />
        )}
        <button type="submit" aria-disabled={saving || undefined} className={`${smallButtonClass("primary")} max-md:w-full`}>
          <span aria-live="polite">{note ? (saving ? "Adding note" : "Add note") : saving ? "Sending reply" : "Send reply"}</span>
        </button>
      </div>
      {!note && (
        <p className={`flex items-center justify-end gap-1.5 text-[13px] max-md:justify-center ${warn ? "font-semibold text-danger" : "text-muted"}`}>
          {emailTo === null ? (
            "Replies to the sample customer aren't emailed."
          ) : warn ? (
            <>
              <Icon path={alertIcon} className="size-3.5 shrink-0" />
              <span className="min-w-0 [overflow-wrap:anywhere]">
                {suspended !== null
                  ? `${suspended} is suspended, so this reply won't be emailed.`
                  : `Today's limit of ${DAILY_EMAIL_LIMIT} emails is used up. Your reply is saved, and you can send it again tomorrow.`}
              </span>
            </>
          ) : (
            <>
              <Icon path={envelopeIcon} className="size-3.5 shrink-0" />
              <span className="min-w-0 [overflow-wrap:anywhere]">Emailed to {emailTo}</span>
            </>
          )}
        </p>
      )}
    </form>
  );
}

/**
 * Keeps the composer above a phone's keyboard: the keyboard covers the page without making it shorter, so while it is
 * up the app's frame (app-frame.tsx) takes the height that can still be seen. Pinch zoom also shrinks that: ignored.
 */
function useKeyboardRoom() {
  useEffect(() => {
    const seen = window.visualViewport;
    if (!seen) return;
    const root = document.documentElement;
    const fit = () => {
      if (seen.scale !== 1) return;
      const covered = window.innerHeight - seen.height > 100;
      if (covered) {
        root.style.setProperty("--app-height", `${seen.height}px`);
        window.scrollTo(0, 0);
      } else root.style.removeProperty("--app-height");
    };
    seen.addEventListener("resize", fit);
    return () => {
      seen.removeEventListener("resize", fit);
      root.style.removeProperty("--app-height");
    };
  }, []);
}
