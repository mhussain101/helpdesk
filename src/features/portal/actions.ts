"use server";

import { refresh } from "next/cache";
import { sendPlaced } from "@/features/tickets/send-placed";
import { createFileStore } from "@/lib/file-store";
import { requireCustomer } from "./require-customer";
import { markAsSolved, replyToRequest } from "./requests";

/** text: what was typed, after a refusal. */
export type ReplyState = { text: string; error?: string };

/**
 * "Send reply" on a request's page (#521): the page then shows the reply, and the emails to staff go after that. A suspended customer's is held,
 * and answered as anyone's is. A request that is no longer theirs shows "We can't find that request".
 */
export async function sendReplyAction(reference: string, _prev: ReplyState, formData: FormData): Promise<ReplyState> {
  const { workspace, db, customer } = await requireCustomer();
  const text = String(formData.get("reply") ?? "");
  const result = await replyToRequest({ db, customer }, { store: createFileStore(), workspace }, String(reference), text);
  if (!result.ok && result.error) return { text, error: result.error };
  if (result.ok) sendPlaced({ db, workspace }, result.placed);
  refresh();
  return { text: "" };
}

/** "Mark as solved" on a request's page (#525): the page then shows it solved, or "We can't find that request" when it is no longer theirs. */
export async function markAsSolvedAction(reference: string): Promise<void> {
  const { db, customer } = await requireCustomer();
  await markAsSolved({ db, customer }, String(reference));
  refresh();
}
