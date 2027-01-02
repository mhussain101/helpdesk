"use server";

import { refresh } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getMainDb } from "@/db/client";
import { notUploaded, STORAGE_FULL } from "@/features/files/file-rules";
import type { Chosen, FileRefusal } from "@/features/files/files";
import { filesIn, type PublicUploads } from "@/features/files/public-uploads";
import { sendPlaced } from "@/features/tickets/send-placed";
import { createBotCheck } from "@/features/web-form/bot-check";
import { requestIp } from "@/lib/auth-parts";
import { createFileStore } from "@/lib/file-store";
import { saveMyDetails, type DetailsErrors, type DetailsInput } from "./profile";
import { requireCustomer } from "./require-customer";
import {
  checkRequestUpload,
  copySomeoneIn,
  markAsSolved,
  replyToRequest,
  sendNewRequest,
  sendUploadedRequest,
  startRequestUpload,
  type NewRequestErrors,
  type NewRequestInput,
} from "./requests";

/** Where the customer's browser may upload a file chosen for a reply on this request (#523), or why it can't be attached. before: the bytes of those chosen before it. */
export async function startRequestUploadAction(reference: string, asked: { name: string; size: number }, before: number) {
  const { workspace, db, customer } = await requireCustomer();
  const name = String(asked.name);
  const started = await startRequestUpload({ db, customer }, { store: createFileStore(), workspace }, String(reference), { name, size: Number(asked.size) }, Number(before));
  return started.ok ? started : noUpload(started.error, name);
}

/** Whether what their browser uploaded can be attached. */
export async function checkRequestUploadAction(reference: string, chosen: Chosen) {
  const { workspace, db, customer } = await requireCustomer();
  const [uploadId, name] = [String(chosen.uploadId), String(chosen.name)];
  const checked = await checkRequestUpload({ db, customer }, { store: createFileStore(), workspace }, String(reference), { uploadId, name });
  return checked.ok ? checked : noUpload(checked.error, name);
}

/** error: null when the request is no longer theirs: the page then says so. */
function noUpload(error: string | null, name: string) {
  if (error === null) refresh();
  return { ok: false as const, error: error ?? notUploaded(name) };
}

/** text: what was typed, after a refusal. fileErrors: why it can't go with its files. */
export type ReplyState = { text: string; error?: string; fileErrors?: FileRefusal[] };

/**
 * "Send reply" on a request's page (#521): the page then shows the reply, and the emails to staff go after that. A suspended customer's is held,
 * and answered as anyone's is. A request that is no longer theirs shows "We can't find that request". files: those uploaded for it (#523).
 */
export async function sendReplyAction(reference: string, files: Chosen[], formData: FormData): Promise<ReplyState> {
  const { workspace, db, customer } = await requireCustomer();
  const text = String(formData.get("reply") ?? "");
  const chosen = files.map(({ uploadId, name }) => ({ uploadId: String(uploadId), name: String(name) }));
  const result = await replyToRequest({ db, customer }, { store: createFileStore(), workspace, chosen }, String(reference), text);
  if (!result.ok && "fileErrors" in result) return { text, fileErrors: result.fileErrors };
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

/** values: what was sent, for a form sent before its script had loaded. */
export type DetailsState = { values: DetailsInput; fieldErrors: DetailsErrors; saved: boolean };

/** "Save" under "Your details" in Profile (#528): the page and its menu then show what was saved. */
export async function saveMyDetailsAction(_prev: DetailsState, formData: FormData): Promise<DetailsState> {
  const { db, customer } = await requireCustomer();
  const field = (name: string) => String(formData.get(name) ?? "");
  // Left as it started, the menu chose nothing (decision 528.1).
  const timezone = field("timezone") === field("timezoneStart") ? null : field("timezone");
  const values = { name: field("name"), country: field("country"), number: field("number"), timezone };
  const result = await saveMyDetails({ db, customer }, values);
  if (!result.ok) return { values, fieldErrors: result.fieldErrors, saved: false };
  refresh();
  return { values, fieldErrors: {}, saved: true };
}

/** problem, checks, uploads: as the web form's RequestState has them. takeOff: which of the form's files can't go, by their place. */
export type NewRequestState = { values: NewRequestInput; fieldErrors: NewRequestErrors; takeOff?: number[]; problem?: string; checks: number; uploads?: PublicUploads };

/**
 * "Send request" on New request (#522): opens the new request's page, which says that it was sent, and the receipt and the emails to staff go
 * after that. A suspended customer's has no page yet, so My requests says it. One with files takes two sends, as on the web form (#523): the first
 * gives uploads, and the second, with the pass from it, sends the request.
 */
export async function sendNewRequestAction(prev: NewRequestState, formData: FormData): Promise<NewRequestState> {
  const { workspace, db, customer } = await requireCustomer();
  const field = (name: string) => String(formData.get(name) ?? "");
  const values = { cc: field("cc"), subject: field("subject"), message: field("message") };
  const [botCheck, pass, files] = [field("botCheck"), field("pass"), filesIn(field("files"))];
  // Never from the form itself.
  if (!files) return { values, fieldErrors: { files: [STORAGE_FULL.customer] }, checks: prev.checks };
  const deps = { main: await getMainDb(), workspace, files: { store: createFileStore(), workspace } };
  const result = pass
    ? await sendUploadedRequest({ db, customer }, deps, { ...values, pass, files })
    : await sendNewRequest({ db, customer }, { ...deps, botCheck: createBotCheck(), ip: requestIp(await headers()) }, { ...values, botCheck, files });
  if (!result.ok) {
    if ("uploads" in result) return { values, fieldErrors: {}, checks: prev.checks, uploads: result.uploads };
    if ("problem" in result) return { values, fieldErrors: {}, problem: result.problem, checks: prev.checks + 1 };
    // Not ticked yet: the box may still be ticking itself, so it is left to.
    const usedUp = result.checked || (botCheck !== "" && result.fieldErrors.botCheck !== undefined);
    return { values, fieldErrors: result.fieldErrors, takeOff: result.takeOff, checks: prev.checks + (usedUp ? 1 : 0) };
  }
  sendPlaced({ db, workspace }, result.placed);
  redirect(result.placed ? `/portal/${result.placed.number}?sent=1` : "/portal?sent=1");
}
