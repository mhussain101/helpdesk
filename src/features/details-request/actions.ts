"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { requirePublicWorkspace } from "@/features/workspaces/public-workspace";
import { requireWorkspace } from "@/features/workspaces/require-workspace";
import { createMailer } from "@/lib/mailer";
import { askForDetails, saveDetails, type DetailsErrors, type DetailsInput } from "./details-request";

/** "Ask for details" (#202) on a customer of the signed-in staff member's own workspace, then redraws the page. Returns why the email didn't go, if it didn't. */
export async function askForDetailsAction(customerId: string): Promise<{ error?: string }> {
  const { db, workspace } = await requireWorkspace();
  const result = await askForDetails({ db, workspace, mailer: createMailer() }, String(customerId));
  if (!result.error) refresh();
  return result;
}

export type DetailsState = { values: DetailsInput; fieldErrors: DetailsErrors };

/** "Save details" on the page of a customer's emailed link (#202), at this subdomain's workspace. A link that has stopped working meanwhile shows its page again, which says so. */
export async function saveDetailsAction(_prev: DetailsState, formData: FormData): Promise<DetailsState> {
  const { db } = await requirePublicWorkspace();
  const field = (name: string) => String(formData.get(name) ?? "");
  const values = { name: field("name"), country: field("country"), number: field("number") };
  const result = await saveDetails(db, field("token"), values);
  if (result.state === "saved") redirect("/details/saved");
  if (result.state === "gone") refresh();
  return { values, fieldErrors: result.state === "invalid" ? result.fieldErrors : {} };
}
