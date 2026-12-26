"use server";

import { refresh } from "next/cache";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { deployment } from "@/features/tenancy/site";
import { requirePublicWorkspace } from "@/features/workspaces/public-workspace";
import { getAuth, requestIp } from "@/lib/auth";
import { createMailer } from "@/lib/mailer";
import { createBotCheck } from "./bot-check";
import { REQUEST_COOKIE, type SentRequest } from "./request-cookie";
import { saveRequestPhone, sendRequest, type RequestErrors, type RequestInput } from "./requests";

/**
 * problem: a refusal that isn't about one field, for the top of the card. checks: how many bot checks this page's sends
 * have used up; each new number starts the box afresh, as a token works once.
 */
export type RequestState = { values: RequestInput; fieldErrors: RequestErrors; problem?: string; checks: number };

/**
 * "Send request" on a business's web form (#144): holds the request at this subdomain's workspace, emails its sender
 * the link that sends it, then opens "Check your email to send your request". Every refusal comes back
 * with what was typed: a bad field, too many sends from one internet address, or a bot check that didn't pass (#145).
 */
export async function sendRequestAction(prev: RequestState, formData: FormData): Promise<RequestState> {
  const { workspace, openDb } = await requirePublicWorkspace();
  const field = (name: string) => String(formData.get(name) ?? "");
  const values: RequestInput = {
    firstName: field("firstName"),
    surname: field("surname"),
    email: field("email"),
    subject: field("subject"),
    message: field("message"),
  };
  const deps = {
    db: await openDb(),
    workspace,
    mailer: createMailer(),
    accounts: await getDb(),
    ip: requestIp(await getAuth(), await headers()),
    botCheck: createBotCheck(),
  };
  const botCheck = field("botCheck");
  const result = await sendRequest(deps, { ...values, botCheck, trap: field("topic") });
  if (!result.ok) {
    if ("problem" in result) return { values, fieldErrors: {}, problem: result.problem, checks: prev.checks + 1 };
    const { fieldErrors } = result;
    // Not ticked yet: the box may still be ticking itself, so it is left to.
    const usedUp = botCheck !== "" && fieldErrors.botCheck !== undefined;
    return { values, fieldErrors, checks: prev.checks + (usedUp ? 1 : 0) };
  }
  const sent: SentRequest = { email: result.email, delayed: result.delayed };
  (await cookies()).set(REQUEST_COOKIE, JSON.stringify(sent), {
    httpOnly: true,
    sameSite: "lax",
    secure: deployment().rootUrl.startsWith("https:"),
    path: "/contact",
  });
  redirect("/contact/check-email");
}

/** done: "saved" thanks them; "kept" only takes the card away, as they have a number by now. */
export type RequestPhoneState = { values: { country: string; number: string }; error?: string; done?: "saved" | "kept" };

/**
 * "Save number" under "Request sent" (#146): saves it to the customer whose emailed link this is, at this subdomain's
 * workspace. A link that has stopped working meanwhile shows its page again, which says so.
 */
export async function saveRequestPhoneAction(_prev: RequestPhoneState, formData: FormData): Promise<RequestPhoneState> {
  const { openDb } = await requirePublicWorkspace();
  const values = { country: String(formData.get("country") ?? ""), number: String(formData.get("number") ?? "") };
  const result = await saveRequestPhone(await openDb(), String(formData.get("token") ?? ""), values);
  if (result.state === "gone") refresh();
  if (result.state === "saved" || result.state === "kept") return { values, done: result.state };
  return { values, error: result.state === "invalid" ? result.error : undefined };
}
