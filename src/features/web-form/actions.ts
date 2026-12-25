"use server";

import { randomUUID } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { deployment } from "@/features/tenancy/site";
import { requirePublicWorkspace } from "@/features/workspaces/public-workspace";
import { createMailer } from "@/lib/mailer";
import { REQUEST_COOKIE, type SentRequest } from "./request-cookie";
import { sendRequest, type RequestErrors, type RequestInput } from "./requests";

export type RequestState = { values: RequestInput; fieldErrors: RequestErrors };

/**
 * "Send request" on a business's web form (#144): holds the request at this subdomain's workspace, emails its sender
 * the link that sends it, then opens "Check your email to send your request". A bad field comes back as its error.
 */
export async function sendRequestAction(_prev: RequestState, formData: FormData): Promise<RequestState> {
  const { workspace, openDb } = await requirePublicWorkspace();
  const field = (name: keyof RequestInput) => String(formData.get(name) ?? "");
  const values: RequestInput = {
    firstName: field("firstName"),
    surname: field("surname"),
    email: field("email"),
    subject: field("subject"),
    message: field("message"),
  };
  const result = await sendRequest({ db: await openDb(), workspace, mailer: createMailer() }, values);
  if (!result.ok) return { values, fieldErrors: result.fieldErrors };
  const sent: SentRequest = { id: randomUUID(), email: result.email, delayed: result.delayed };
  (await cookies()).set(REQUEST_COOKIE, JSON.stringify(sent), {
    httpOnly: true,
    sameSite: "lax",
    secure: deployment().rootUrl.startsWith("https:"),
    path: "/contact",
  });
  redirect("/contact/check-email");
}
