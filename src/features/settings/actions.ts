"use server";

import { refresh } from "next/cache";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { after } from "next/server";
import { getMainDb, getRegionDb } from "@/db/client";
import { liveChatNowMail } from "@/features/chatnow-email/live";
import { openSignIn } from "@/features/tenancy/open-sign-in";
import { requireWorkspace } from "@/features/workspaces/require-workspace";
import { staffWorkspaceHere } from "@/features/workspaces/staff-workspace";
import { getStaffAuth } from "@/lib/auth";
import { createDnsLookup } from "@/lib/dns-lookup";
import { createDomainService } from "@/lib/domain-service";
import { createMailer } from "@/lib/mailer";
import { changeSubdomain, newSubdomainError, sendSubdomainChanged, type ChangeSubdomainErrors } from "./change-subdomain";
import { saveEmailSettings, type EmailSettingsErrors, type EmailSettingsValues } from "./email-settings";
import { addOwnDomain, checkOwnDomain, removeOwnDomain } from "./own-domain";
import { addSupportAddress, chooseReplyAddress, removeSupportAddress, sendForwardingTest, type Changed } from "./support-addresses";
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

/** What a refused change to the support addresses, or to the own domain, says. None: it was made. */
export type SettingsAnswer = { error?: string };

/** Adds a support address (#203), then redraws the page, which lists it. */
export async function addSupportAddressAction(address: string): Promise<SettingsAnswer> {
  const inWorkspace = await requireWorkspace();
  return answer(await addSupportAddress({ main: await getMainDb(), regionDbs: getRegionDb }, inWorkspace, String(address)));
}

/** Emails a support address its forwarding test (#203), then redraws the page, which watches for it. */
export async function sendForwardingTestAction(id: string): Promise<SettingsAnswer> {
  const inWorkspace = await requireWorkspace();
  return answer(await sendForwardingTest({ regionDbs: getRegionDb, chatNow: liveChatNowMail() }, inWorkspace, String(id)));
}

/** Has emails to customers come from this support address (#206), then redraws the page, which says so. */
export async function chooseReplyAddressAction(id: string): Promise<SettingsAnswer> {
  return answer(await chooseReplyAddress(await requireWorkspace(), String(id)));
}

/** Takes a support address off (#203), then redraws the page. */
export async function removeSupportAddressAction(id: string): Promise<void> {
  const inWorkspace = await requireWorkspace();
  if (!(await removeSupportAddress({ regionDbs: getRegionDb }, inWorkspace, String(id)))) notFound();
  refresh();
}

/** What the own domain is asked of. "Not found" where the mail service has no own domains: the page doesn't show them there. */
function domainDeps() {
  const service = createDomainService();
  if (!service) notFound();
  return { regionDbs: getRegionDb, service, dns: createDnsLookup() };
}

/** Adds the workspace's own domain (#205), then redraws the page, which shows its records. */
export async function addOwnDomainAction(domain: string): Promise<SettingsAnswer> {
  const inWorkspace = await requireWorkspace();
  return answer(await addOwnDomain({ ...domainDeps(), main: await getMainDb() }, inWorkspace, String(domain)));
}

/** Looks once whether the own domain's records are there, and whether it is verified (#205), then redraws the page. */
export async function checkOwnDomainAction(): Promise<SettingsAnswer & { verified: boolean }> {
  const inWorkspace = await requireWorkspace();
  const result = await checkOwnDomain({ ...domainDeps(), main: await getMainDb(), chatNow: liveChatNowMail() }, inWorkspace);
  return { ...answer(result), verified: result?.ok === true && result.verified };
}

/** Takes the own domain off (#205), then redraws the page. */
export async function removeOwnDomainAction(): Promise<SettingsAnswer> {
  const inWorkspace = await requireWorkspace();
  return answer(await removeOwnDomain(domainDeps(), inWorkspace));
}

function answer(result: Changed | null): SettingsAnswer {
  if (!result) notFound();
  refresh();
  return result.ok ? {} : { error: result.error };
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
  const deps = { auth, region: here.region, regionDbs: getRegionDb, main: await getMainDb(), mailer: createMailer(), headers: requestHeaders };
  const result = await changeSubdomain(deps, inWorkspace, { subdomain, password: String(formData.get("password") ?? "") });
  if (!result) notFound();
  if (!result.ok) return { subdomain, fieldErrors: {}, ...result };
  after(() => sendSubdomainChanged({ db: inWorkspace.db, chatNow: liveChatNowMail() }, result.changed));
  // Every session is over already: this takes the dead one's cookie from this browser.
  await auth.api.signOut({ headers: requestHeaders }).catch(() => undefined);
  return openSignIn(result.changed.to, { moved: "1" });
}
