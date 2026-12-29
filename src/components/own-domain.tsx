"use client";
// Send from your own domain, on the Email page of Settings (#205, docs/DESIGN.md "Settings, Email in 3b"): the field that adds
// the domain, then its 3 DNS records until it is verified. Check now goes on looking for a minute, and each look redraws the page.
// Once verified it says where emails to customers come from, or what is still missing for that (#206). When it no longer is, the records are back (#207).
import { useEffect, useId, useRef, useState, useTransition, type FormEvent } from "react";
import { DAILY_EMAIL_LIMIT } from "@/features/customer-email/daily-limit";
import { addOwnDomainAction, checkOwnDomainAction, removeOwnDomainAction } from "@/features/settings/actions";
import type { OwnDomain as SavedDomain } from "@/features/settings/own-domain";
import { CopyButton } from "./copy-button";
import { closeDialogOf, Dialog, useFocusOnceGone } from "./dialog";
import { Field, FieldError } from "./fields";
import { ReadOnlyValue } from "./read-only-value";
import { Button, Notice, Pill, Strong, SubmitButton } from "./ui";

const LOOK_EVERY_MS = 4_000;
const LOOK_FOR_MS = 60_000;

/** checked: when it was last checked, as it is shown. */
type Shown = Omit<SavedDomain, "checkedAt"> & { checked: string | null };

/** builtIn: the helpdesk's own address, which its emails come from meanwhile. replyAddress: the support address they come from (#206), or null. */
export function OwnDomain({ builtIn, replyAddress, domain }: { builtIn: string; replyAddress: string | null; domain: Shown | null }) {
  const heading = useRef<HTMLHeadingElement>(null);
  // The button that was pressed goes, so the cursor goes to the heading.
  const toHeading = () => heading.current?.focus();
  return (
    <section aria-labelledby="own-domain" className="mt-6 flex flex-col gap-4 border-t border-line pt-5">
      <div className="flex flex-col gap-1.5">
        <h3 ref={heading} tabIndex={-1} id="own-domain" className="text-base font-semibold text-ink outline-none">
          Send from your own domain
        </h3>
        {!domain && (
          <p className="text-sm text-muted">
            Your emails to customers come from <Strong>{builtIn}</Strong>. To send them from your own address, like support@acme.com, show that
            the domain is yours.
          </p>
        )}
      </div>
      {domain ? <AddedDomain key={domain.domain} builtIn={builtIn} replyAddress={replyAddress} {...domain} onRemoved={toHeading} /> : <AddDomain onAdded={toHeading} />}
    </section>
  );
}

function AddDomain({ onAdded }: { onAdded: () => void }) {
  const [domain, setDomain] = useState("");
  const [error, setError] = useState<string>();
  const [adding, startAdding] = useTransition();
  const form = useRef<HTMLFormElement>(null);
  const id = useId();

  // Refused: back to the field.
  useEffect(() => {
    if (error) form.current?.querySelector("input")?.focus();
  }, [error]);

  const add = (event: FormEvent) => {
    event.preventDefault();
    if (adding) return;
    startAdding(async () => {
      setError(undefined);
      const answer = await addOwnDomainAction(domain);
      if (!answer.error) onAdded();
      startAdding(() => setError(answer.error));
    });
  };

  return (
    <form ref={form} onSubmit={add} noValidate className="flex items-start gap-2 max-md:flex-col max-md:items-stretch">
      <div className="min-w-0 flex-1">
        <Field
          label="Your domain"
          fieldSize="app"
          id={`${id}-domain`}
          name="ownDomain"
          inputMode="url"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          value={domain}
          onChange={(event) => setDomain(event.target.value)}
          hint="For example acme.com or help.acme.com."
          error={error}
        />
      </div>
      {/* On the field's own line: under its label (20 px) and the gap below that. */}
      <Button type="submit" look="outline" size="app" busy={adding} busyLabel="Adding domain" className="md:mt-6.5">
        Add domain
      </Button>
    </form>
  );
}

function AddedDomain({ builtIn, replyAddress, domain, verified, records, noDmarc, checked, daysLeft, onRemoved }: Shown & { builtIn: string; replyAddress: string | null; onRemoved: () => void }) {
  const { checking, foundVerified, error, check } = useChecks();
  const [removing, setRemoving] = useState(false);
  const removeButton = useRef<HTMLButtonElement>(null);
  const allFound = records.every(({ found }) => found);
  // It was verified before, so it isn't removed for not being.
  const broken = !verified && daysLeft === null;
  const lastChecked = checked && `Last checked ${checked}.`;

  return (
    <>
      <ReadOnlyValue
        label="Your domain"
        action={
          <>
            {verified ? <Pill tone="available">Verified</Pill> : broken ? <Pill tone="taken">Not verified</Pill> : <Pill tone="unverified">Not verified yet</Pill>}
            <Button ref={removeButton} look="danger" size="small" onClick={() => setRemoving(true)}>
              Remove domain
            </Button>
          </>
        }
      >
        <span className="min-w-0 truncate">{domain}</span>
      </ReadOnlyValue>
      {/* Always here, so that a screen reader hears it when it comes. */}
      <div role="status" className="empty:hidden *:mb-0">
        {verified && foundVerified && !checking && <Notice tone="success">{domain} is verified.</Notice>}
        {broken && (
          <Notice tone="danger">
            <p className="[overflow-wrap:anywhere]">
              {domain} is no longer verified, so your emails to customers come from {builtIn}, at most {DAILY_EMAIL_LIMIT} a day. Put back the records
              marked Not found and it works again by itself.
            </p>
          </Notice>
        )}
      </div>
      {verified && (
        <div className="*:mb-0">
          {replyAddress ? (
            <Notice tone="success">
              <p className="[overflow-wrap:anywhere]">
                Your emails to customers come from <Strong>{replyAddress}</Strong>.
              </p>
            </Notice>
          ) : (
            <Notice tone="info">
              <p className="[overflow-wrap:anywhere]">
                <b className="font-semibold">One step left.</b> Add a support address at {domain} and send it a test email. Until then your emails to customers
                come from {builtIn}.
              </p>
            </Notice>
          )}
        </div>
      )}
      {!verified && !broken && (
        <p className="text-sm text-ink [overflow-wrap:anywhere]">
          Add these 3 records where you manage {domain}&apos;s DNS, then press Check now. They only say that ChatNow&apos;s mail service may send for{" "}
          {domain}: your own email stays where it is.
        </p>
      )}
      {!verified && <Records records={records} />}
      <div className="flex flex-col gap-1.5">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <Button {...(verified ? { look: "outline", size: "small" } : { look: "primary", size: "app" })} busy={checking} busyLabel="Checking" onClick={check} className="max-md:w-full">
            Check now
          </Button>
          <p className="min-w-0 flex-[1_1_16rem] text-[13px] text-muted">
            {checking
              ? "This page updates by itself."
              : [lastChecked, verified ? checked && allFound && "All 3 records found." : "New records can take up to an hour to show."].filter(Boolean).join(" ")}
          </p>
        </div>
        <div role="alert">{error && !checking && <FieldError>{error}</FieldError>}</div>
      </div>
      {!verified && !broken && noDmarc && (
        <div className="*:mb-0">
          <Notice tone="info">
            <p className="[overflow-wrap:anywhere]">
              {domain} has no DMARC record. Your emails are still sent, but mail providers trust a domain more when it has one. Whoever manages
              your DNS can add it.
            </p>
          </Notice>
        </div>
      )}
      {!verified && daysLeft !== null && (
        <p className="text-[13px] text-muted">
          A domain that isn&apos;t verified within 7 days is removed. {daysLeft} {daysLeft === 1 ? "day" : "days"} left.
        </p>
      )}
      {removing && (
        <RemoveDialog
          domain={domain}
          builtIn={builtIn}
          onRemoved={onRemoved}
          onClose={() => {
            setRemoving(false);
            removeButton.current?.focus();
          }}
        />
      )}
    </>
  );
}

/** Check now: looks every few seconds for a minute, or until the domain is verified. Not a transition: React would hold back what each look redraws until the last. */
function useChecks() {
  const [checking, setChecking] = useState(false);
  const [foundVerified, setFoundVerified] = useState(false);
  const [error, setError] = useState<string>();
  const here = useRef(false);
  useEffect(() => {
    here.current = true;
    return () => {
      here.current = false;
    };
  }, []);

  const check = async () => {
    setChecking(true);
    setFoundVerified(false);
    setError(undefined);
    const until = performance.now() + LOOK_FOR_MS;
    try {
      while (here.current) {
        const answer = await checkOwnDomainAction();
        setError(answer.error);
        setFoundVerified(answer.verified);
        if (answer.error || answer.verified || performance.now() + LOOK_EVERY_MS > until) return;
        await new Promise((resolve) => setTimeout(resolve, LOOK_EVERY_MS));
      }
    } finally {
      setChecking(false);
    }
  };
  return { checking, foundVerified, error, check };
}

function Records({ records }: { records: Shown["records"] }) {
  const cell = "border-t border-line py-2.5 pr-3 align-top";
  return (
    // On a phone it scrolls sideways, by keyboard too. relative: holds the heading that is only for screen readers, which would make the whole window scroll.
    <div role="region" aria-label="DNS records" tabIndex={0} className="relative overflow-x-auto focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-text">
      <table className="w-full min-w-150 table-fixed text-left text-sm text-ink">
        <thead className="text-[13px] text-muted">
          <tr>
            <th scope="col" className="w-18 pb-2 font-semibold">
              Type
            </th>
            <th scope="col" className="pb-2 font-semibold">
              Name
            </th>
            <th scope="col" className="pb-2 font-semibold">
              Value
            </th>
            <th scope="col" className="w-28 pb-2">
              <span className="sr-only">Found or not</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {records.map(({ name, value, found }) => (
            <tr key={name}>
              <td className={cell}>CNAME</td>
              {[
                { text: name, label: "Copy name" },
                { text: value, label: "Copy value" },
              ].map(({ text, label }) => (
                <td key={label} className={cell}>
                  <span className="block font-mono text-[13px] break-all">{text}</span>
                  <div className="-ml-2">
                    <CopyButton asText text={text} label={label} />
                  </div>
                </td>
              ))}
              <td className={cell}>
                {found ? <Pill tone="available">Found</Pill> : <Pill tone="taken">Not found</Pill>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function RemoveDialog({ domain, builtIn, onRemoved, onClose }: { domain: string; builtIn: string; onRemoved: () => void; onClose: () => void }) {
  const [error, setError] = useState<string>();
  const [removing, startRemoving] = useTransition();
  const onItsWayRef = useFocusOnceGone(onRemoved);

  const remove = (event: FormEvent) => {
    event.preventDefault();
    if (removing) return;
    startRemoving(async () => {
      setError(undefined);
      onItsWayRef.current = true;
      const answer = await removeOwnDomainAction();
      if (answer.error) onItsWayRef.current = false;
      startRemoving(() => setError(answer.error));
    });
  };

  return (
    <Dialog title={`Remove ${domain}?`} busy={removing} onClose={onClose}>
      <p className="mb-5 [overflow-wrap:anywhere]">
        Your emails to customers will come from {builtIn} again, at most {DAILY_EMAIL_LIMIT} a day. Your support addresses stay, and customers can
        still write to them.
      </p>
      <div role="alert">{error && !removing && <Notice tone="danger">{error}</Notice>}</div>
      <form onSubmit={remove} className="flex items-center gap-3">
        <SubmitButton inApp pending={removing} busyLabel="Removing">
          Remove domain
        </SubmitButton>
        <Button look="text" unavailable={removing} onClick={(event) => closeDialogOf(event.currentTarget)}>
          Cancel
        </Button>
      </form>
    </Dialog>
  );
}
