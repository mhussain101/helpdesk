"use client";
// The composer (#87, docs/DESIGN.md "The open ticket"), pinned under the thread: Reply or Internal note, the text box,
// and the one button that sends. The two can't be confused (WS-03): each has its own icon, words and button, and a
// note turns the box the note colour. A reply also sets a status; a note has no status menu. Switching keeps the text.
// Files (#195, #197) stay when it switches too, as the text does (owner, 28 Dec 2026). A reply's go to the customer: over 20 MB as links, which a line says.
// A reply can carry an upload link (#505), but not to someone who is emailed nothing. Its tick stays when it switches too.
import { useEffect, useId, useRef, useState, useTransition } from "react";
import { addMessageAction } from "@/features/tickets/actions";
import { goAsLinks, linksNotice } from "@/features/files/file-rules";
import { uploadLinkHelp } from "@/features/upload-links/upload-link-words";
import { STATUS_LABELS, statusChoices, type TicketStatus } from "@/features/tickets/labels";
import { tooFewLeft } from "@/features/customer-email/delivery-words";
import { AttachButton, AttachedFiles, useFileDrop } from "./attachments";
import type { ShownCc } from "./cc-chip";
import { CcRow } from "./cc-row";
import { alertIcon, Icon, infoIcon, lockIcon } from "./icon";
import { CheckboxField, SelectField, TextAreaField } from "./fields";
import { Form } from "./form";
import { Button } from "./ui";
import { useUnsentMessage } from "./unsent-message";

const replyIcon = "M9 7l-5 5 5 5M4 12h10a6 6 0 0 1 6 6v1";

const kinds = [
  { kind: "reply", label: "Reply", icon: replyIcon },
  { kind: "note", label: "Internal note", icon: lockIcon },
] as const;

/**
 * threadId: the thread's element; after adding, its newest entry (latest) is scrolled into view. sample: the ticket is the sample customer's, who is never emailed (#142). emailsLeft: how many of today's emails are left (#143), of emailLimit: a reply that needs more, one for the customer and one for each CC (#192), is saved but not sent. customer: what they are called; a reply to a suspended one (#185) is saved but not sent. ccs: the people copied in; null when the ticket can't have any, which hides who a reply goes to. What is typed is kept by the UnsentMessage around it. Give each ticket its own composer (key), so no error moves to another ticket.
 */
export function Composer({
  id,
  status,
  sample,
  emailsLeft,
  emailLimit,
  customer,
  ccs,
  threadId,
  latest,
}: {
  id: string;
  status: TicketStatus;
  sample: boolean;
  emailsLeft: number;
  emailLimit: number;
  customer: { name: string; suspended: boolean };
  ccs: ShownCc[] | null;
  threadId: string;
  latest: string;
}) {
  const { kind, setKind, text, setText, chosen, setChosen, withUploadLink, setWithUploadLink, attachments } = useUnsentMessage();
  /** The last send's: what is wrong with the text, or with the status. */
  const [answer, setAnswer] = useState<{ error?: string; statusError?: string }>();
  const [saving, startSaving] = useTransition();
  // Set at the first press, before anything redraws, so a second press adds nothing.
  const sending = useRef(false);
  const added = useRef(false);
  const attachButton = useRef<HTMLButtonElement>(null);
  const fieldId = useId();
  useKeyboardRoom();

  useEffect(() => {
    if (!added.current) return;
    added.current = false;
    document.getElementById(threadId)?.lastElementChild?.scrollIntoView({ block: "end" });
  }, [latest, threadId]);

  const note = kind === "note";
  const drop = useFileDrop(attachments, saving);
  // Suspended CCs are left off a reply.
  const copied = (ccs ?? []).filter((cc) => !cc.suspended).length;
  const warning = sample ? null : customer.suspended ? `${customer.name} is suspended, so this reply won't be emailed.` : tooFewLeft(1 + copied, emailsLeft, emailLimit);
  // Not for a customer who is emailed nothing.
  const asLinks = !note && !sample && !customer.suspended && goAsLinks(attachments.files);
  const offersUploadLink = !note && !sample && !customer.suspended;
  const uploadLink = offersUploadLink && withUploadLink;
  const choices = statusChoices(status);
  // New chosen here, then the ticket left New: back to the default.
  const setTo = choices.includes(chosen) ? chosen : "pending";

  const add = () => {
    if (sending.current) return;
    sending.current = true;
    if (answer?.statusError) setAnswer(undefined);
    startSaving(async () => {
      try {
        // With no text it is refused whatever its files, so that needn't wait for them.
        const files = text.trim() ? await attachments.ready() : [];
        if (!files) return;
        const result = await addMessageAction(id, note ? { kind, body: text } : { kind, body: text, status: setTo, withUploadLink: uploadLink }, files);
        // Together with the end of saving: until then the status menu is off, and can't take the cursor.
        startSaving(() => setAnswer(result));
        if (result.fileErrors) attachments.refuse(result.fileErrors);
        if (result.fileErrors || result.error || result.statusError) return;
        added.current = true;
        setText("");
        attachments.clear();
        setChosen("pending");
        setWithUploadLink(false);
      } finally {
        sending.current = false;
      }
    });
  };

  // It scrolls once it is taller than the pane: many CCs (#192) on a phone with its keyboard up.
  return (
    <Form onSubmit={add} answer={answer} {...drop.form} aria-label="Add to this ticket" className="relative flex max-h-full shrink-0 flex-col gap-2.5 overflow-y-auto border-t border-line px-4 py-3 md:px-6 md:py-4">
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
                setAnswer(undefined);
              }}
              className="absolute inset-0 cursor-pointer appearance-none rounded-full outline-none"
            />
            <Icon path={choice.icon} className="size-4" />
            {choice.label}
          </label>
        ))}
      </fieldset>
      {!note && ccs && <CcRow ticketId={id} customer={customer.name} ccs={ccs} />}
      <TextAreaField
        label={note ? "Your internal note" : "Your reply"}
        id={`${fieldId}-text`}
        name="body"
        look={kind}
        value={text}
        readOnly={saving}
        onChange={(event) => setText(event.currentTarget.value)}
        error={answer?.error}
        answer={answer}
        dropping={drop.dropping}
        onPaste={drop.paste}
      />
      <AttachedFiles attachments={attachments} button={attachButton} saving={saving} />
      {/* Always here, so that a screen reader hears it as it comes. */}
      <div role="status" className={asLinks ? "" : "sr-only"}>
        {asLinks && (
          <p className="flex items-start gap-1.5 text-[13px] text-muted">
            <Icon path={infoIcon} className="mt-0.5 size-3.5 shrink-0" />
            <span className="min-w-0 [overflow-wrap:anywhere]">{linksNotice(customer.name, copied)}</span>
          </p>
        )}
      </div>
      <div className="flex flex-wrap items-center justify-end gap-x-4 gap-y-2.5">
        <div className="mr-auto flex flex-wrap items-center gap-x-4">
          <AttachButton attachments={attachments} button={attachButton} saving={saving} className="-ml-2" />
          {offersUploadLink && (
            <CheckboxField
              label="Include an upload link"
              id={`${fieldId}-upload-link`}
              name="withUploadLink"
              checked={withUploadLink}
              disabled={saving}
              onChange={(event) => setWithUploadLink(event.currentTarget.checked)}
              aria-describedby={uploadLink ? `${fieldId}-upload-link-help` : undefined}
            />
          )}
        </div>
        {/* Under the whole row; on a phone, where the row breaks, straight under the box. */}
        {uploadLink && (
          <p id={`${fieldId}-upload-link-help`} className="basis-full text-[13px] text-muted [overflow-wrap:anywhere] md:order-last">
            {uploadLinkHelp(customer.name)}
          </p>
        )}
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
            error={answer?.statusError}
            answer={answer}
            onChange={(event) => setChosen(event.currentTarget.value as TicketStatus)}
          />
        )}
        <Button type="submit" look="primary" size="small" busy={saving} busyLabel={note ? "Adding note" : "Sending reply"} className="max-md:w-full">
          {note ? "Add note" : "Send reply"}
        </Button>
      </div>
      {/* Only when the reply won't be emailed (owner, 27 Dec 2026, #250). */}
      {!note && (sample || warning) && (
        <p className={`flex items-center justify-end gap-1.5 text-[13px] max-md:justify-center ${warning ? "font-semibold text-danger" : "text-muted"}`}>
          {sample ? (
            "Replies to the sample customer aren't emailed."
          ) : (
            <>
              <Icon path={alertIcon} className="size-3.5 shrink-0" />
              <span className="min-w-0 [overflow-wrap:anywhere]">{warning}</span>
            </>
          )}
        </p>
      )}
    </Form>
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
