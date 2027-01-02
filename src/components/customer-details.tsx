"use client";
// A customer's page (#83, docs/DESIGN.md "Customer panel and customer page", baseline §1f): the email under the name
// opens a small menu, Send email and Copy email address, and the details form changes who the customer is with New
// customer's fields and rules. The menu is only here, not on a ticket's customer panel.
import Link from "next/link";
import { useActionState, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { saveCustomerAction, signOutCustomerEverywhereAction, type CustomerDetailsState, type NewCustomerValues } from "@/features/customers/actions";
import { Icon } from "./icon";
import { useMenu } from "./menu";
import { PhoneField, type PhoneCountry } from "./phone-field";
import { Field } from "./fields";
import { Form } from "./form";
import { ReadOnlyValue } from "./read-only-value";
import { Button, linkClass, Notice, SubmitButton } from "./ui";
import { useOnce } from "./use-once";

const focusRing = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-text";
const itemClass = `flex h-10 w-full items-center rounded-lg px-3 text-left text-sm font-semibold text-ink hover:bg-selected-row focus-visible:bg-selected-row ${focusRing} max-md:h-11`;

/** The email as a menu button: Send email (a mailto: link to the agent's own mail app) and Copy email address. */
export function EmailMenu({ email }: { email: string }) {
  const { open, close, box, buttonProps, menuProps } = useMenu();
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    close(true);
    await navigator.clipboard.writeText(email);
    setCopied(true);
  };

  return (
    <div ref={box} className="relative self-start">
      <button
        {...buttonProps}
        className={`inline-flex min-h-11 items-center gap-1 rounded-sm text-[15px] text-ink [overflow-wrap:anywhere] hover:text-accent-text ${focusRing}`}
      >
        {email}
        <Icon path="M6 9l6 6 6-6" className="size-4 shrink-0 text-muted" />
      </button>
      {open && (
        <ul
          {...menuProps}
          aria-label={email}
          className="absolute top-full left-0 z-20 flex w-60 flex-col gap-0.5 rounded-xl border border-line bg-surface p-2 shadow-(--float-shadow)"
        >
          <li role="none">
            <a href={`mailto:${email}`} role="menuitem" tabIndex={-1} className={itemClass} onClick={() => close(false)}>
              Send email
            </a>
          </li>
          <li role="none">
            <button type="button" role="menuitem" tabIndex={-1} className={itemClass} onClick={copy}>
              Copy email address
            </button>
          </li>
        </ul>
      )}
      {/* Said to a screen reader, and shown, once the address is copied. */}
      <p role="status" className="text-[13px] text-muted">
        {copied ? "Email address copied" : ""}
      </p>
    </div>
  );
}

/** Name, Email and Phone (optional) with Save changes. Saving redraws the page and the list. underPhone: "Ask for details" (#202), or nothing. login: "Has a login since 26 Dec 2026" or "No login" (#482). loginOf: what a customer who has a login is called, for the message that a new address ends it (#487) and for "Sign out everywhere" (#512); else null. maySignOut: whether this staff member may sign the customer out everywhere (#512). */
export function CustomerDetailsForm({
  id,
  values,
  countries,
  underPhone,
  login,
  loginOf,
  maySignOut,
}: {
  id: string;
  values: NewCustomerValues;
  countries: PhoneCountry[];
  underPhone?: ReactNode;
  login: string;
  loginOf: string | null;
  maySignOut: boolean;
}) {
  // The page behind has fields of these names too: these need IDs of their own.
  const formId = useId();
  const [state, formAction, pending] = useActionState(saveCustomerAction.bind(null, id), {
    values,
    fieldErrors: {},
    saved: false,
  } satisfies CustomerDetailsState);
  // What was saved last. The fields are drawn again to show it when it isn't what was typed (the email in lower case, the phone in its own form). Else, and
  // after a refusal, they are left alone, with the cursor in them.
  const [sent, setSent] = useState<Record<string, unknown>>(values);
  const [stored, setStored] = useState({ values: state.values, redrawn: 0 });
  /** What is in Email now. */
  const [email, setEmail] = useState(values.email);
  if (state.saved && state.values !== stored.values) {
    const asTyped = Object.entries(state.values).every(([name, value]) => sent[name] === value);
    setStored({ values: state.values, redrawn: asTyped ? stored.redrawn : stored.redrawn + 1 });
    if (!asTyped) setEmail(state.values.email);
  }

  /** How often they were signed out everywhere from here: each time the message is drawn, and so said, again. */
  const [signOuts, setSignOuts] = useState(0);
  if (loginOf === null && signOuts > 0) setSignOuts(0);
  const signedOutBox = useRef<HTMLDivElement>(null);
  const loginBox = useRef<HTMLDivElement>(null);
  const signOut = useOnce(async () => {
    if (await signOutCustomerEverywhereAction(id)) setSignOuts((times) => times + 1);
    // Their login has just gone, and the button with it: the cursor goes to "No login".
    else loginBox.current?.focus();
  });
  // The button is under the fields, and the message above them may be off the screen.
  useEffect(() => {
    if (signOuts > 0) signedOutBox.current?.scrollIntoView({ block: "nearest" });
  }, [signOuts]);
  // Next keeps a page you leave, hidden, with its state: coming back doesn't say it again.
  useLayoutEffect(() => () => setSignOuts(0), []);

  // Compared as it is saved, trimmed and in any case, with the address the customer has now, which someone else may have changed.
  const endsLogin = loginOf !== null && email.trim().toLowerCase() !== values.email.toLowerCase();

  const emailError =
    state.sameEmail && state.fieldErrors.email ? (
      <>
        {state.fieldErrors.email}{" "}
        <Link href={`/customers/${state.sameEmail}`} className={linkClass}>
          Open customer
        </Link>
      </>
    ) : (
      state.fieldErrors.email
    );

  return (
    <div className="max-w-md">
      {/* Always on the page, empty when there is nothing to say, so a screen reader announces the words as they appear. */}
      <div ref={signedOutBox} role="status" className="scroll-mt-4 [overflow-wrap:anywhere]">
        {signOuts > 0 && (
          <Notice key={signOuts} tone="success">
            {loginOf} is signed out everywhere
          </Notice>
        )}
      </div>
      <Form
        action={formAction}
        onSubmit={(event) => setSent(Object.fromEntries(new FormData(event.currentTarget)))}
        answer={state}
        className="flex flex-col gap-4.5"
      >
        <div key={stored.redrawn} className="flex flex-col gap-4.5">
          <Field
            label="Name"
            id={`${formId}-name`}
            name="name"
            autoComplete="off"
            required
            defaultValue={stored.values.name}
            error={state.fieldErrors.name}
            answer={state}
          />
          <div>
            <Field
              label="Email"
              id={`${formId}-email`}
              name="email"
              type="email"
              inputMode="email"
              autoComplete="off"
              required
              defaultValue={stored.values.email}
              onChange={(event) => setEmail(event.target.value)}
              error={emailError}
              answer={state}
            />
            {/* Always on the page, empty when there is nothing to say, so a screen reader announces the words as they appear. */}
            <input type="hidden" name="toldLoginEnds" value={endsLogin ? "yes" : ""} />
            <div role="status">
              {endsLogin && (
                <p className="mt-1.5 rounded-field border border-field-border px-4 py-3 text-sm text-ink [overflow-wrap:anywhere]">
                  {loginOf} has a login for this address. If you change it, that login ends and they sign up again with the new address.
                </p>
              )}
            </div>
          </div>
          <PhoneField
            label="Phone"
            id={`${formId}-number`}
            optional
            countries={countries}
            country={stored.values.country}
            number={stored.values.number}
            error={state.fieldErrors.number}
            answer={state}
          />
        </div>
        {underPhone}
        <div className="flex flex-col gap-2">
          <div ref={loginBox} tabIndex={-1} className="outline-none">
            <ReadOnlyValue label="Login">{login}</ReadOnlyValue>
          </div>
          {loginOf !== null && maySignOut && (
            <div className="flex flex-wrap gap-2">
              <Button {...signOut.button} look="outline" size="small" busy={signOut.busy} busyLabel="Signing out">
                Sign out everywhere
              </Button>
            </div>
          )}
        </div>
        <div className="flex flex-col gap-2 md:flex-row md:items-center md:gap-4">
          <div className="md:w-44">
            <SubmitButton pending={pending} busyLabel="Saving">
              Save changes
            </SubmitButton>
          </div>
          <p role="status" className="text-[13px] text-muted">
            {state.saved && !pending ? "Changes saved" : ""}
          </p>
        </div>
      </Form>
    </div>
  );
}
