"use client";
// Copy (docs/DESIGN.md "Settings"): puts the text on the clipboard, then reads "Copied", with a tick, for 2 seconds. A
// browser that refuses the clipboard leaves it reading "Copy".
import { useEffect, useState } from "react";
import { Icon } from "./icon";
import { Button } from "./ui";

const COPIED_FOR_MS = 2_000;

/** label: what it reads, for one of several, such as "Copy name". asText: a text button, as in a table. */
export function CopyButton({ text, label = "Copy", asText = false }: { text: string; label?: string; asText?: boolean }) {
  /** Which press it reads "Copied" for, so that another one starts the 2 seconds again; 0 for none. */
  const [copied, setCopied] = useState(0);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(0), COPIED_FOR_MS);
    return () => clearTimeout(timer);
  }, [copied]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      return;
    }
    setCopied((press) => press + 1);
  };

  return (
    <Button {...(asText ? { look: "text" } : { look: "outline", size: "small" })} onClick={copy} className="gap-1.5">
      {copied > 0 && <Icon path="M5 12.5l4.5 4.5L19 7.5" className="size-4" />}
      <span aria-live="polite">{copied > 0 ? "Copied" : label}</span>
    </Button>
  );
}
