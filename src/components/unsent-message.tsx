"use client";
// What is typed in the composer and not sent yet: a reply or an internal note, its status, its tick for an upload link (#505) and its files (#389,
// docs/DESIGN.md "Deleting and restoring"). It is kept around the open ticket, not in the composer, which goes when a
// deleted ticket makes way for the bar: so Undo brings it all back, and a file that was uploading carries on. It is only
// in this window's memory, never in the browser's storage or on the server.
import { createContext, use, useState, type ReactNode } from "react";
import type { TicketStatus } from "@/features/tickets/labels";
import { useAttachments } from "./attachments";

function useUnsent() {
  const [kind, setKind] = useState<"reply" | "note">("reply");
  const [text, setText] = useState("");
  const [chosen, setChosen] = useState<TicketStatus>("pending");
  const [withUploadLink, setWithUploadLink] = useState(false);
  const attachments = useAttachments();
  return { kind, setKind, text, setText, chosen, setChosen, withUploadLink, setWithUploadLink, attachments };
}

const Unsent = createContext<ReturnType<typeof useUnsent> | null>(null);

/** Goes around the composer and what takes its ticket's place. Give each person and ticket their own (key), so that nothing typed moves to another. */
export function UnsentMessage({ children }: { children: ReactNode }) {
  return <Unsent value={useUnsent()}>{children}</Unsent>;
}

export function useUnsentMessage() {
  const unsent = use(Unsent);
  if (!unsent) throw new Error("The composer needs an UnsentMessage around it.");
  return unsent;
}
