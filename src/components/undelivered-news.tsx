"use client";
// News that a reply couldn't be delivered (#151, docs/DESIGN.md "Emailing a reply") comes after the reply says "Emailed
// to": within seconds as a rule, now and then hours later. While a reply on the open ticket says so, the screen is
// redrawn every five seconds for a minute, then once a minute, and as its tab comes back into view; a hidden tab isn't.
// So the reply's line, the ticket's status and its history line change without a reload.
import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";

const SOON_MS = 5_000;
const SOON_FOR_MS = 60_000;
const LATER_MS = 60_000;

/**
 * emailed: the replies that say "Emailed to", as one text; empty when there are none, and then nothing is looked for. A new
 * one starts the minute again. latest, children: the ticket's last "couldn't be delivered" history line, its ID and its
 * words, which a screen reader hears politely when it comes while the ticket is open. Give each ticket its own (key).
 */
export function UndeliveredNews({ emailed, latest, children }: { emailed: string; latest?: string; children: ReactNode }) {
  const router = useRouter();
  const [known] = useState(latest);

  useEffect(() => {
    if (!emailed) return;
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
  }, [emailed, router]);

  return (
    <div role="status" className="sr-only">
      {latest !== known && <p key={latest}>{children}</p>}
    </div>
  );
}
