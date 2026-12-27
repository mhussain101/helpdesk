"use server";

import { refresh } from "next/cache";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { after } from "next/server";
import { getMainDb } from "@/db/client";
import { openSignIn } from "@/features/tenancy/open-sign-in";
import { requireWorkspace } from "@/features/workspaces/require-workspace";
import { staffWorkspaceHere } from "@/features/workspaces/staff-workspace";
import { getStaffAuth } from "@/lib/auth";
import { createMailer } from "@/lib/mailer";
import { changeSubdomain, newSubdomainError, sendSubdomainChanged, type ChangeSubdomainErrors } from "./change-subdomain";
import { saveEmailSettings, type EmailSettingsErrors, type EmailSettingsValues } from "./email-settings";
import { saveWorkspaceSettings, type SenderNameChange, type WorkspaceSettingsErrors, type WorkspaceSettingsValues } from "./workspace-settings";

/** senderNameChange: nothing is saved yet, as the new name changes the sender name too: send it again with renameSender to agree (#153). */
export type WorkspaceSettingsState = {
  values: WorkspaceSettingsValues;
  fieldErrors: WorkspaceSettingsErrors;
  saved: boolean;
  senderNameChange?: SenderNameChange;
};

/** Saves the Workspace page, then redraws the page so the avatar menu shows the new name at once. */
export async function saveWorkspaceSettingsAction(_prev: WorkspaceSettingsState, formData: FormData): Promise<WorkspaceSettingsState> {
  const inWorkspace = await requireWorkspace();
  const values: WorkspaceSettingsValues = {
    workspaceName: String(formData.get("workspaceName") ?? ""),
    timezone: String(formData.get("timezone") ?? ""),
  };
  const result = await saveWorkspaceSettings(inWorkspace, values, { renameSender: formData.has("renameSender") });
  if (!result) notFound();
  if (!result.ok) return { values, fieldErrors: result.fieldErrors, saved: false, senderNameChange: result.senderNameChange };
  refresh();
  return { values: result.saved, fieldErrors: {}, saved: true };
}

export type EmailSettingsState = { values: EmailSettingsValues; fieldErrors: EmailSettingsErrors; saved: boolean };

/** Saves the Email page (#153): the sender name and the switch together. */
export async function saveEmailSettingsAction(_prev: EmailSettingsState, formData: FormData): Promise<EmailSettingsState> {
  const inWorkspace = await requireWorkspace();
  const values: EmailSettingsValues = {
    senderName: String(formData.get("senderName") ?? ""),
    poweredByOnEmails: formData.has("poweredByOnEmails"),
  };
  const result = await saveEmailSettings(inWorkspace, values);
  if (!result) notFound();
  if (!result.ok) return { values, fieldErrors: result.fieldErrors, saved: false };
  refresh();
  return { values: result.saved, fieldErrors: {}, saved: true };
}

/** The dialog's live check of the new subdomain (#152): why it can't be used, or null if it can. */
export async function checkNewSubdomainAction(subdomain: string): Promise<{ error: string | null }> {
  return { error: await newSubdomainError(await getMainDb(), await requireWorkspace(), subdomain) };
}

/** subdomain: the one these errors are about. problem: a refusal that isn't about one field. changeableOn: both changes are used up until then. */
export type ChangeSubdomainState = { subdomain: string; fieldErrors: ChangeSubdomainErrors; problem?: string; changeableOn?: string };

/** Changes the subdomain (#152), emails staff, and takes the owner to the new address's sign-in page. */
export async function changeSubdomainAction(_prev: ChangeSubdomainState, formData: FormData): Promise<ChangeSubdomainState> {
  const inWorkspace = await requireWorkspace();
  const subdomain = String(formData.get("subdomain") ?? "");
  const requestHeaders = await headers();
  const here = await staffWorkspaceHere();
  if (!here) notFound();
  const auth = await getStaffAuth(here);
  const deps = { auth, region: here.region, main: await getMainDb(), mailer: createMailer(), headers: requestHeaders };
  const result = await changeSubdomain(deps, inWorkspace, { subdomain, password: String(formData.get("password") ?? "") });
  if (!result) notFound();
  if (!result.ok) return { subdomain, fieldErrors: {}, ...result };
  after(() => sendSubdomainChanged({ db: inWorkspace.db, mailer: deps.mailer }, result.changed));
  // Every session is over already: this takes the dead one's cookie from this browser.
  await auth.api.signOut({ headers: requestHeaders }).catch(() => undefined);
  return openSignIn(result.changed.to, { moved: "1" });
}
