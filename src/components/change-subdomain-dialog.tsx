"use client";
// "Change subdomain" (#152, docs/DESIGN.md "Dialogs"): the new subdomain and the owner's password. Once it is changed the
// owner is on the new address's sign-in page. With both changes of the last 30 days used up it only says so.
import { startTransition, useActionState, useEffect, useId, useRef, useState, type FormEvent } from "react";
import { changeSubdomainAction, checkNewSubdomainAction, type ChangeSubdomainState } from "@/features/settings/actions";
import { closeDialogOf, Dialog } from "./dialog";
import { SubdomainField } from "./subdomain-field";
import { Field } from "./fields";
import { Notice, smallButtonClass, SubmitButton, textButtonClass } from "./ui";

/** domain: what subdomains sit under. email: the owner's, for their password manager. changeableOn: "23 Jan 2027" when it can't be changed until then. */
export function ChangeSubdomainDialog({
  domain,
  email,
  changeableOn,
  onClose,
}: {
  domain: string;
  email: string;
  changeableOn: string | null;
  onClose: () => void;
}) {
  const [state, formAction, pending] = useActionState(changeSubdomainAction, { subdomain: "", fieldErrors: {} } satisfies ChangeSubdomainState);
  const [subdomain, setSubdomain] = useState("");
  const form = useRef<HTMLFormElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  const id = useId();
  const notUntil = state.changeableOn ?? changeableOn;

  // A refusal puts focus on the first bad field, or on Close when nothing else is left.
  useEffect(() => {
    if (state.changeableOn) close.current?.focus();
    else form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [state]);

  // Submitting through startTransition, not the form's own action, so nothing typed is cleared on a refusal.
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startTransition(() => formAction(data));
  }

  return (
    <Dialog title="Change subdomain" busy={pending} onClose={onClose}>
      {notUntil ? (
        <>
          <Notice tone="info" role="status">
            You&apos;ve changed the subdomain twice in 30 days. You can change it again on {notUntil}.
          </Notice>
          <button ref={close} type="button" onClick={(event) => closeDialogOf(event.currentTarget)} className={smallButtonClass("outline")}>
            Close
          </button>
        </>
      ) : (
        <>
          <p className="mb-5">
            Your helpdesk moves to the new address straight away. Everyone is signed out and signs in there. The old address takes people to
            the new one for 90 days, and your helpdesk&apos;s email address changes with it.
          </p>
          {state.problem && !pending && (
            <Notice tone="danger" role="alert">
              {state.problem}
            </Notice>
          )}
          <form ref={form} action={formAction} onSubmit={submit} noValidate className="flex flex-col gap-5">
            <SubdomainField
              label="New subdomain"
              fieldSize="app"
              id={`${id}-subdomain`}
              name="subdomain"
              domain={domain}
              value={subdomain}
              onChange={setSubdomain}
              check={checkNewSubdomainAction}
              refused={{ subdomain: state.subdomain, error: state.fieldErrors.subdomain }}
            />
            {/* So a password manager offers the owner's password, and doesn't take the subdomain for their username. */}
            <input type="text" autoComplete="username" value={email} readOnly hidden />
            <Field
              label="Your password"
              fieldSize="app"
              id={`${id}-password`}
              name="password"
              type="password"
              autoComplete="current-password"
              required
              error={state.fieldErrors.password}
            />
            <div className="flex items-center gap-3">
              <SubmitButton inApp pending={pending} busyLabel="Changing subdomain">
                Change subdomain
              </SubmitButton>
              <button
                type="button"
                aria-disabled={pending || undefined}
                onClick={(event) => {
                  if (!pending) closeDialogOf(event.currentTarget);
                }}
                className={textButtonClass}
              >
                Cancel
              </button>
            </div>
          </form>
        </>
      )}
    </Dialog>
  );
}
