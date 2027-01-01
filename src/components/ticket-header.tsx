"use client";
// The open ticket's header (#86, docs/DESIGN.md "The open ticket"): "#132 · created 21 Dec by Aisha Khan" (or "from the web form", #144, or "by email", #148) with Files (#196), Edit,
// Mark as spam (#187), Delete (#92), the subject as the screen's h1, then the Status, Priority and Assignee menus, 36 px in a row (full width and 44 px
// on a phone). Each menu saves as soon as a value is chosen; Edit turns the subject into a field in place, where Enter
// or Save subject saves it and Escape or Cancel leaves it as it was. The server writes the history line.
import { useEffect, useId, useOptimistic, useRef, useState, useTransition, type FormEvent, type KeyboardEvent, type ReactNode } from "react";
import { changeTicketAction } from "@/features/tickets/actions";
import { PRIORITY_LABELS, STATUS_LABELS, statusChoices, type TicketPriority, type TicketStatus } from "@/features/tickets/labels";
import type { HeaderField } from "@/features/tickets/tickets";
import { DeleteButton, SpamButton } from "./deleted-ticket";
import { Field, SelectField } from "./fields";
import { Button, pageTitleClass } from "./ui";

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
  /** Whether it has Mark as spam: for who may delete tickets, and not on the sample ticket. */
  maySpam: boolean;
  /** Before Edit: the button that opens the Files sheet (#196). */
  files?: ReactNode;
  /** After the menus: the button that opens the customer panel under 1280 px (#88). */
  children?: ReactNode;
};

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
        <div className="flex min-h-9 flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <p className="text-[13px] text-muted">
            #{number} · created <time dateTime={created.iso}>{created.date}</time> {created.how}
          </p>
          {!editing && (
            <div className="flex flex-wrap items-center gap-2">
              {props.files}
              <Button ref={editButton} look="text" onClick={() => setEditing(true)}>
                Edit
              </Button>
              {props.maySpam && <SpamButton id={id} />}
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
  return (
    <SelectField
      label={label}
      id={`${useId()}-${field}`}
      name={field}
      fieldSize="menu"
      labelPlace="before"
      options={options}
      value={shown}
      onChange={(event) => {
        const value = event.currentTarget.value;
        startSaving(async () => {
          show(value);
          await changeTicketAction(id, { field, value });
        });
      }}
    />
  );
}

/** The subject as a field, in place of the title. A refused subject stays typed, with its error under the field until it is changed. */
function SubjectForm({ id, subject, onDone }: { id: string; subject: string; onDone: () => void }) {
  const [answer, setAnswer] = useState<{ error?: string }>();
  const [saving, startSaving] = useTransition();
  const input = useRef<HTMLInputElement>(null);
  const fieldId = useId();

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
        setAnswer(result);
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
    <form onSubmit={save} onKeyDown={cancelOnEscape} noValidate className="group flex flex-col gap-1.5">
      <Field ref={input} label="Subject" id={fieldId} name="subject" fieldSize="app" autoComplete="off" defaultValue={subject} error={answer?.error} answer={answer} />
      <div className="flex items-center gap-2 group-has-[[aria-invalid]]:pt-1.5">
        <Button type="submit" look="primary" size="small" busy={saving} busyLabel="Saving subject">
          Save subject
        </Button>
        <Button look="text" onClick={onDone}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
