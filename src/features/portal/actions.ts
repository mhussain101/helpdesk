"use server";

import { refresh } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getMainDb } from "@/db/client";
import { sendPlaced } from "@/features/tickets/send-placed";
import { createBotCheck } from "@/features/web-form/bot-check";
import { requestIp } from "@/lib/auth-parts";
import { createFileStore } from "@/lib/file-store";
import { requireCustomer } from "./require-customer";
import { copySomeoneIn, markAsSolved, replyToRequest, sendNewRequest, type NewRequestErrors, type NewRequestInput } from "./requests";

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

/** email: what was typed, after a refusal. */
export type AddSomeoneState = { email: string; error?: string };

/**
 * "Add" under "Add someone" on a request's page (#524): the page then shows them in "Copied in", or "We can't find that request" when it is no longer
 * theirs.
 */
export async function addSomeoneAction(reference: string, _prev: AddSomeoneState, formData: FormData): Promise<AddSomeoneState> {
  const { workspace, db, customer } = await requireCustomer();
  const email = String(formData.get("email") ?? "");
  const result = await copySomeoneIn({ db, customer }, { main: await getMainDb(), workspace }, String(reference), email);
  if (!result.ok && result.error) return { email, error: result.error };
  refresh();
  return { email: "" };
}

/** "Mark as solved" on a request's page (#525): the page then shows it solved, or "We can't find that request" when it is no longer theirs. */
export async function markAsSolvedAction(reference: string): Promise<void> {
  const { db, customer } = await requireCustomer();
  await markAsSolved({ db, customer }, String(reference));
  refresh();
}

/** problem, checks: as the web form's RequestState has them. */
export type NewRequestState = { values: NewRequestInput; fieldErrors: NewRequestErrors; problem?: string; checks: number };

/**
 * "Send request" on New request (#522): opens the new request's page, which says that it was sent, and the receipt and the emails to staff go
 * after that. A suspended customer's has no page yet, so My requests says it.
 */
export async function sendNewRequestAction(prev: NewRequestState, formData: FormData): Promise<NewRequestState> {
  const { workspace, db, customer } = await requireCustomer();
  const field = (name: string) => String(formData.get(name) ?? "");
  const values = { cc: field("cc"), subject: field("subject"), message: field("message") };
  const botCheck = field("botCheck");
  const deps = { main: await getMainDb(), workspace, files: { store: createFileStore(), workspace }, botCheck: createBotCheck(), ip: requestIp(await headers()) };
  const result = await sendNewRequest({ db, customer }, deps, { ...values, botCheck });
  if (!result.ok) {
    if ("problem" in result) return { values, fieldErrors: {}, problem: result.problem, checks: prev.checks + 1 };
    // Not ticked yet: the box may still be ticking itself, so it is left to.
    const usedUp = botCheck !== "" && result.fieldErrors.botCheck !== undefined;
    return { values, fieldErrors: result.fieldErrors, checks: prev.checks + (usedUp ? 1 : 0) };
  }
  sendPlaced({ db, workspace }, result.placed);
  redirect(result.placed ? `/portal/${result.placed.number}?sent=1` : "/portal?sent=1");
}
