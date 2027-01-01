"use client";
// News of the open ticket's emails (docs/DESIGN.md "Emailing a reply"), without a reload. While a reply is being sent the
// screen is redrawn every two seconds; past a minute the server says "Not sent", so this always ends. Once one has gone,
// that it was delivered (#250) or couldn't be (#151) comes within seconds as a rule, now and then hours later: the screen
// is redrawn every five seconds for a minute, then once a minute, and as its tab comes back into view; a hidden tab isn't.
// Each address has news of its own, so that goes on until all of them failed (#418).
// What changed also shows in a toast, gone after five seconds: the reply's mark keeps saying it.
import { useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useState, type ReactNode } from "react";
import { deliveryToasts, moreNewsToCome, type Deliveries, type DeliveryLook, type DeliveryToast } from "@/features/customer-email/delivery-words";
import { DeliveryIcon } from "./delivery-mark";

const SENDING_MS = 2_000;
const SOON_MS = 5_000;
const SOON_FOR_MS = 60_000;
const LATER_MS = 60_000;
const TOAST_MS = 5_000;

/**
 * deliveries: what became of each public reply. latest, children: the ticket's last "couldn't be delivered" history line,
 * its ID and its words, which a screen reader hears politely when it comes while the ticket is open. Give each ticket its own (key).
 */
export function DeliveryNews({ deliveries, latest, children }: { deliveries: Deliveries; latest?: string; children: ReactNode }) {
  const router = useRouter();
  const [known] = useState(latest);
  const [seen, setSeen] = useState(deliveries);
  const [toasts, setToasts] = useState<DeliveryToast[]>([]);
  const [shown, setShown] = useState(true);
  if (JSON.stringify(seen) !== JSON.stringify(deliveries)) {
    setSeen(deliveries);
    const fresh = shown ? deliveryToasts(seen, deliveries) : [];
    if (fresh.length > 0) setToasts([...toasts.filter(({ key }) => fresh.every((toast) => toast.key !== key)), ...fresh]);
  }

  // Next keeps a page you leave, hidden, with its state: coming back shows no old toast, and none for what came meanwhile.
  useLayoutEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- only an effect knows that the page is shown again
    setShown(true);
    return () => {
      setShown(false);
      setToasts([]);
    };
  }, []);

  const sending = Object.values(deliveries).some((delivery) => delivery?.state === "sending");
  /** The replies that went and may have more news, as one text: a new one starts the minute again. */
  const awaitingNews = Object.keys(deliveries).filter((id) => moreNewsToCome(deliveries[id])).join();

  useEffect(() => {
    if (!sending) return;
    const timer = setInterval(() => router.refresh(), SENDING_MS);
    return () => clearInterval(timer);
  }, [sending, router]);

  useEffect(() => {
    if (!awaitingNews) return;
    const since = Date.now();
    let timer: ReturnType<typeof setTimeout>;
    const lookLater = () => {
      timer = setTimeout(look, Date.now() - since < SOON_FOR_MS ? SOON_MS : LATER_MS);
    };
    const look = () => {
      if (document.visibilityState === "visible") router.refresh();
      lookLater();
    };
    const back = () => {
      if (document.visibilityState === "visible") router.refresh();
    };
    lookLater();
    document.addEventListener("visibilitychange", back);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", back);
    };
  }, [awaitingNews, router]);

  return (
    <>
      <div role="status" className="sr-only">
        {latest !== known && <p key={latest}>{children}</p>}
      </div>
      {/* Always here, so that a screen reader hears each toast as it comes. */}
      <div role="status" data-toasts className="pointer-events-none fixed inset-x-4 top-4 z-30 flex flex-col items-center gap-2">
        {toasts.map((toast) => (
          <TimedToast key={toast.key} toast={toast} onDone={setToasts} />
        ))}
      </div>
    </>
  );
}

function TimedToast({ toast: { key, look, words }, onDone }: { toast: DeliveryToast; onDone: (change: (toasts: DeliveryToast[]) => DeliveryToast[]) => void }) {
  useEffect(() => {
    const timer = setTimeout(() => onDone((toasts) => toasts.filter((other) => other.key !== key)), TOAST_MS);
    return () => clearTimeout(timer);
  }, [key, onDone]);
  return <ToastCard look={look} words={words} />;
}

export function ToastCard({ look, words }: { look: DeliveryLook; words: string }) {
  return (
    <p className="flex max-w-110 items-start gap-2 rounded-xl border border-line bg-surface px-4 py-2.5 text-sm font-semibold text-ink shadow-(--float-shadow)">
      <span className="mt-0.5">
        <DeliveryIcon look={look} />
      </span>
      <span className="min-w-0 [overflow-wrap:anywhere]">{words}</span>
    </p>
  );
}
