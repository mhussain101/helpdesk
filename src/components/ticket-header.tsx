"use client";
// The open ticket's header (#86, docs/DESIGN.md "The open ticket"): "#132 · created 21 Dec by Aisha Khan" (or "from the web form", #144, or "by email", #148) with Edit,
// Delete (#92), the subject as the screen's h1, then the Status, Priority and Assignee menus, 36 px in a row (full width and 44 px
// on a phone). Each menu saves as soon as a value is chosen; Edit turns the subject into a field in place, where Enter
// or Save subject saves it and Escape or Cancel leaves it as it was. The server writes the history line.
import { useEffect, useOptimistic, useRef, useState, useTransition, type FormEvent, type KeyboardEvent, type ReactNode } from "react";
import { changeTicketAction } from "@/features/tickets/actions";
import { PRIORITY_LABELS, STATUS_LABELS, statusChoices, type TicketPriority, type TicketStatus } from "@/features/tickets/labels";
import type { HeaderField } from "@/features/tickets/tickets";
import { DeleteButton } from "./deleted-ticket";
import { FieldError, fieldBox, labelClass, pageTitleClass, smallButtonClass, textButtonClass } from "./ui";

export type TicketHeaderProps = {
  id: string;
  number: number;
  /** When it was made, as the header writes it ("21 Dec") and for <time>, and how: "by Aisha Khan", "from the web form", "by email". */
  created: { date: string; iso: string; how: string };
  subject: string;
  status: TicketStatus;
  priority: TicketPriority;
  assigneeId: string | null;
  /** The Assignee menu after "Unassigned": the workspace's staff (and a former one still assigned). */
  assignees: { id: string; name: string }[];
  /** After the menus: the button that opens the customer panel under 1280 px (#88). */
  children?: ReactNode;
};

const focusRing = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-text";

export function TicketHeader(props: TicketHeaderProps) {
  const { id, number, created, subject } = props;
  const [editing, setEditing] = useState(false);
  const editButton = useRef<HTMLButtonElement>(null);
  const backToEdit = useRef(false);

  // After saving or cancelling, the cursor goes back to Edit.
  useEffect(() => {
    if (!editing && backToEdit.current) {
      backToEdit.current = false;
      editButton.current?.focus();
    }
  }, [editing]);
  const stopEditing = () => {
    backToEdit.current = true;
    setEditing(false);
  };

  return (
    <>
      <div className="flex flex-col gap-1.5">
        <div className="flex min-h-9 items-center justify-between gap-3">
          <p className="text-[13px] text-muted">
            #{number} · created <time dateTime={created.iso}>{created.date}</time> {created.how}
          </p>
          {!editing && (
            <div className="flex shrink-0 items-center gap-2">
              <button ref={editButton} type="button" onClick={() => setEditing(true)} className={textButtonClass}>
                Edit
              </button>
              <DeleteButton id={id} />
            </div>
          )}
        </div>
        {editing ? (
          <>
            {/* The screen keeps its one h1 while its subject is being edited. */}
            <h1 className="sr-only">{subject}</h1>
            <SubjectForm id={id} subject={subject} onDone={stopEditing} />
          </>
        ) : (
          <h1 className={`${pageTitleClass} [overflow-wrap:anywhere]`}>{subject}</h1>
        )}
      </div>
      <div className="flex flex-col gap-3 md:flex-row md:flex-wrap md:items-center md:gap-x-6 md:gap-y-2">
        <Menu
          id={id}
          field="status"
          label="Status"
          current={props.status}
          options={statusChoices(props.status).map((value) => ({ value, label: STATUS_LABELS[value] }))}
        />
        <Menu
          id={id}
          field="priority"
          label="Priority"
          current={props.priority}
          options={Object.entries(PRIORITY_LABELS).map(([value, label]) => ({ value, label }))}
        />
        <Menu
          id={id}
          field="assignee"
          label="Assignee"
          current={props.assigneeId ?? ""}
          options={[{ value: "", label: "Unassigned" }, ...props.assignees.map((s) => ({ value: s.id, label: s.name }))]}
        />
        {props.children}
      </div>
    </>
  );
}

/** One of the header's menus: it shows the value chosen at once, and saves it. */
function Menu({
  id,
  field,
  label,
  current,
  options,
}: {
  id: string;
  field: Exclude<HeaderField, "subject">;
  label: string;
  current: string;
  options: { value: string; label: string }[];
}) {
  const [shown, show] = useOptimistic(current);
  const [, startSaving] = useTransition();
  const menuId = `ticket-${field}`;
  return (
    <div className="flex flex-col gap-1.5 md:flex-row md:items-center md:gap-2">
      <label htmlFor={menuId} className="text-sm text-muted">
        {label}
      </label>
      <div className="relative">
        <select
          id={menuId}
          value={shown}
          onChange={(event) => {
            const value = event.currentTarget.value;
            startSaving(async () => {
              show(value);
              await changeTicketAction(id, { field, value });
            });
          }}
          className={`h-9 w-full min-w-0 appearance-none rounded-field border-[1.5px] border-field-border bg-surface pr-10 pl-3 text-base font-semibold text-ink max-md:h-11 md:w-auto ${focusRing}`}
        >
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <svg
          aria-hidden="true"
          viewBox="0 0 16 16"
          className="pointer-events-none absolute top-1/2 right-3.5 size-4 -translate-y-1/2 text-ink"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
        >
          <path d="M4 6l4 4 4-4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </div>
    </div>
  );
}

/** The subject as a field, in place of the title. A refused subject shows its error under the field and stays typed. */
function SubjectForm({ id, subject, onDone }: { id: string; subject: string; onDone: () => void }) {
  const [error, setError] = useState<string>();
  const [saving, startSaving] = useTransition();
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    input.current?.focus();
    input.current?.select();
  }, []);

  const save = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving) return;
    const value = input.current!.value;
    startSaving(async () => {
      const result = await changeTicketAction(id, { field: "subject", value });
      if (result.error) {
        setError(result.error);
        input.current?.focus();
      } else onDone();
    });
  };
  const cancelOnEscape = (event: KeyboardEvent) => {
    if (event.key === "Escape") {
      event.preventDefault();
      onDone();
    }
  };

  return (
    <form onSubmit={save} onKeyDown={cancelOnEscape} noValidate className="flex flex-col gap-1.5">
      <label htmlFor="subject" className={labelClass}>
        Subject
      </label>
      <input
        ref={input}
        id="subject"
        name="subject"
        autoComplete="off"
        defaultValue={subject}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? "subject-error" : undefined}
        className={`${fieldBox(error)} h-10 w-full max-md:h-11`}
      />
      {error && <FieldError id="subject-error">{error}</FieldError>}
      <div className="flex items-center gap-2 pt-1.5">
        <button type="submit" aria-disabled={saving || undefined} className={smallButtonClass("primary")}>
          <span aria-live="polite">{saving ? "Saving subject" : "Save subject"}</span>
        </button>
        <button type="button" onClick={onDone} className={textButtonClass}>
          Cancel
        </button>
      </div>
    </form>
  );
}
