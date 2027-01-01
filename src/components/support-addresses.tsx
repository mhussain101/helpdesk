"use client";
// Your own support addresses, on the Email page of Settings (#203, docs/DESIGN.md "Settings, Email in 3b"): the list, each with
// what its test showed, and the field that adds one. While a test is watched for the page is redrawn every three seconds.
// One that didn't arrive may still come, so then it is every 15 seconds; not while the tab is hidden. It always is as the tab
// comes back, as Google's code (#204) comes while the owner is in Gmail. The one that emails to customers come from (#206) has a pill.
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, useTransition, type FormEvent } from "react";
import { DAILY_EMAIL_LIMIT } from "@/features/customer-email/daily-limit";
import { addSupportAddressAction, chooseReplyAddressAction, removeSupportAddressAction, sendForwardingTestAction } from "@/features/settings/actions";
import { SUPPORT_ADDRESSES_MAX } from "@/features/settings/support-address-limit";
import type { SupportAddress } from "@/features/settings/support-addresses";
import { closeDialogOf, Dialog, useFocusOnceGone } from "./dialog";
import { Field, FieldError } from "./fields";
import { alertIcon, circledTickIcon, clockIcon, Icon, infoIcon } from "./icon";
import { Button, linkClass, Notice, Pill, Strong, SubmitButton } from "./ui";

const WAITING_MS = 3_000;
const LATE_MS = 15_000;

/** tested: when its test last arrived, as it is shown. */
type Shown = Omit<SupportAddress, "testedAt"> & { tested: string | null };

/** builtIn: the helpdesk's own address, which they forward to. */
export function SupportAddresses({ builtIn, addresses }: { builtIn: string; addresses: Shown[] }) {
  const router = useRouter();
  const heading = useRef<HTMLHeadingElement>(null);
  const every = addresses.some(({ status }) => status === "waiting") ? WAITING_MS : addresses.some(({ status }) => status === "failed") ? LATE_MS : null;

  useEffect(() => {
    const look = () => {
      if (document.visibilityState === "visible") router.refresh();
    };
    const timer = every === null ? undefined : setInterval(look, every);
    document.addEventListener("visibilitychange", look);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", look);
    };
  }, [every, router]);

  // Chosen here, or by itself as a test passed, the domain was verified or another was removed: said once, until the page is left.
  const replyAddress = addresses.find(({ reply }) => reply === "in_use")?.address ?? null;
  const [shown, setShown] = useState({ replyAddress, isNew: false });
  if (shown.replyAddress !== replyAddress) setShown({ replyAddress, isNew: replyAddress !== null });
  const next = addresses.find(({ reply }) => reply === "can_be")?.address ?? null;

  return (
    <section aria-labelledby="support-addresses" className="mt-6 flex flex-col gap-4 border-t border-line pt-5">
      <div className="flex flex-col gap-1.5">
        <h3 ref={heading} tabIndex={-1} id="support-addresses" className="text-base font-semibold text-ink outline-none">
          Your own support addresses
        </h3>
        <p className="text-sm text-muted">
          Forward your own addresses, like support@acme.com, to <Strong>{builtIn}</Strong> and email sent to them becomes a ticket. Up to{" "}
          {SUPPORT_ADDRESSES_MAX}.
        </p>
      </div>
      {/* Always here, so that a screen reader hears it when it comes. */}
      <div role="status" className="empty:hidden *:mb-0">
        {shown.isNew && (
          <Notice tone="success">
            Your emails to customers now come from <Strong>{shown.replyAddress}</Strong>.
          </Notice>
        )}
      </div>
      {addresses.length > 0 && (
        <ul aria-label="Your own support addresses" className="flex flex-col divide-y divide-line">
          {addresses.map((one) => (
            // Its button goes with the row, so the cursor goes to the heading.
            <AddressRow key={one.id} builtIn={builtIn} one={one} next={next} onRemoved={() => heading.current?.focus()} />
          ))}
        </ul>
      )}
      {addresses.length < SUPPORT_ADDRESSES_MAX && <AddAddress />}
    </section>
  );
}

const looks = {
  untested: { icon: infoIcon, colour: "text-muted" },
  waiting: { icon: clockIcon, colour: "text-muted" },
  works: { icon: circledTickIcon, colour: "text-success" },
  failed: { icon: alertIcon, colour: "text-danger" },
};

/** next: the address that takes over when the reply address is removed, or null: then the built-in one does. */
function AddressRow({ builtIn, one: { id, address, status, tested, reply, google }, next, onRemoved }: { builtIn: string; one: Shown; next: string | null; onRemoved: () => void }) {
  const [error, setError] = useState<string>();
  const [sending, startSending] = useTransition();
  const [removing, startRemoving] = useTransition();
  const [choosing, startChoosing] = useTransition();
  const [asking, setAsking] = useState(false);
  const name = useRef<HTMLParagraphElement>(null);
  const removeButton = useRef<HTMLButtonElement>(null);
  const { icon, colour } = looks[status];
  const words = {
    untested: "Not tested yet",
    waiting: "Waiting for the test email. This can take 2 minutes.",
    works: `Forwarding works · tested ${tested}`,
    failed: "The test email didn't arrive",
  }[status];
  const help = {
    untested: `In your email provider, forward ${address} to ${builtIn}. Then press Send test email.`,
    waiting: null,
    works: null,
    failed: "It didn't arrive within 2 minutes. Check the forwarding, then send it again. If it arrives later, this changes by itself.",
  }[status];

  const send = () =>
    startSending(async () => {
      setError(undefined);
      const answer = await sendForwardingTestAction(id);
      startSending(() => setError(answer.error));
    });
  const choose = () =>
    startChoosing(async () => {
      await chooseReplyAddressAction(id);
      // Its button goes, so the cursor goes to the address, which now has the pill.
      name.current?.focus();
    });
  const remove = () =>
    startRemoving(async () => {
      await removeSupportAddressAction(id);
      onRemoved();
    });

  return (
    <li className="flex flex-col gap-1.5 py-4 first:pt-0">
      <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between lg:gap-3">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <p ref={name} tabIndex={-1} className="min-w-0 text-base font-semibold text-ink outline-none [overflow-wrap:anywhere]">
            {address}
          </p>
          {reply === "in_use" && <Pill tone="available">Reply address</Pill>}
        </div>
        <div className="flex shrink-0 gap-2 max-md:flex-col">
          {reply === "can_be" && (
            <Button look="outline" size="row" busy={choosing} busyLabel="Saving" onClick={choose} aria-label={choosing ? undefined : `Use for replies: ${address}`}>
              Use for replies
            </Button>
          )}
          <Button look="outline" size="row" busy={sending} busyLabel="Sending test email" unavailable={status === "waiting" && !sending} onClick={send} aria-describedby={`${id}-status`}>
            Send test email
          </Button>
          <Button ref={removeButton} look="danger" size="row" busy={removing && !asking} busyLabel="Removing" onClick={reply === "in_use" ? () => setAsking(true) : remove} aria-label={removing ? undefined : `Remove ${address}`}>
            Remove
          </Button>
        </div>
      </div>
      {/* Always here, so that a screen reader hears each change of status politely. */}
      <p id={`${id}-status`} role="status" className={`flex items-start gap-1.5 text-[13px] font-semibold ${colour}`}>
        <Icon path={icon} className="mt-0.5 size-4 shrink-0" />
        <span>{words}</span>
      </p>
      {help && <p className="text-[13px] text-muted [overflow-wrap:anywhere]">{help}</p>}
      {google && <GoogleCode address={address} {...google} />}
      <div role="alert">{error && !sending && <FieldError>{error}</FieldError>}</div>
      {asking && (
        <RemoveReplyAddress
          address={address}
          builtIn={builtIn}
          next={next}
          removing={removing}
          onRemove={remove}
          onRemoved={onRemoved}
          onClose={() => {
            setAsking(false);
            removeButton.current?.focus();
          }}
        />
      )}
    </li>
  );
}

/** Asks first, as the emails to customers will come from elsewhere: from next, or else from the built-in address. */
function RemoveReplyAddress({ address, builtIn, next, removing, onRemove, onRemoved, onClose }: { address: string; builtIn: string; next: string | null; removing: boolean; onRemove: () => void; onRemoved: () => void; onClose: () => void }) {
  const onItsWayRef = useFocusOnceGone(onRemoved);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (removing) return;
    onItsWayRef.current = true;
    onRemove();
  };
  return (
    <Dialog title={`Remove ${address}?`} busy={removing} onClose={onClose}>
      <p className="mb-5 [overflow-wrap:anywhere]">
        It&apos;s your reply address. Your emails to customers will come from {next ? `${next} instead` : `${builtIn} again, at most ${DAILY_EMAIL_LIMIT} a day`}, and
        email sent to {address} will no longer become a ticket.
      </p>
      <form onSubmit={submit} className="flex items-center gap-3">
        <SubmitButton inApp pending={removing} busyLabel="Removing">
          Remove address
        </SubmitButton>
        <Button look="text" unavailable={removing} onClick={(event) => closeDialogOf(event.currentTarget)}>
          Cancel
        </Button>
      </form>
    </Dialog>
  );
}

/** Google's code (#204), in threes to read; the gaps are only drawn, so that a copied code pastes into Gmail as it is. */
function GoogleCode({ address, code, link }: { address: string; code: string; link: string }) {
  return (
    <div className="mt-1.5 -mb-5">
      <Notice tone="info">
        <p className="[overflow-wrap:anywhere]">
          Google sent a code to confirm forwarding from {address}:{" "}
          <b className="font-semibold whitespace-nowrap">
            {code.match(/.{1,3}/g)?.map((three, i) => (
              <span key={i} className={i > 0 ? "ml-1" : undefined}>
                {three}
              </span>
            ))}
          </b>
        </p>
        <p className="mt-1">
          Enter it in Gmail&apos;s forwarding settings, or{" "}
          <a href={link} target="_blank" rel="noopener noreferrer" className={linkClass}>
            open Google&apos;s confirmation link
          </a>
          . Then send a test email.
        </p>
      </Notice>
    </div>
  );
}

function AddAddress() {
  const [address, setAddress] = useState("");
  const [answer, setAnswer] = useState<{ error?: string }>();
  const [adding, startAdding] = useTransition();
  const form = useRef<HTMLFormElement>(null);
  const id = useId();

  // Refused: back to the field.
  useEffect(() => {
    if (answer?.error) form.current?.querySelector("input")?.focus();
  }, [answer]);

  const add = (event: FormEvent) => {
    event.preventDefault();
    if (adding) return;
    startAdding(async () => {
      const next = await addSupportAddressAction(address);
      startAdding(() => {
        setAnswer(next);
        if (!next.error) setAddress("");
      });
    });
  };

  return (
    <form ref={form} onSubmit={add} noValidate className="flex items-start gap-2 max-md:flex-col max-md:items-stretch">
      <div className="min-w-0 flex-1">
        <Field
          label="Support address"
          fieldSize="app"
          id={`${id}-address`}
          name="supportAddress"
          type="email"
          autoComplete="off"
          value={address}
          onChange={(event) => setAddress(event.target.value)}
          error={answer?.error}
          answer={answer}
        />
      </div>
      {/* On the field's own line: under its label (20 px) and the gap below that. */}
      <Button type="submit" look="outline" size="app" busy={adding} busyLabel="Adding address" className="md:mt-6.5">
        Add address
      </Button>
    </form>
  );
}
