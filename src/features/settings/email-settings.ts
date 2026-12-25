// Settings, Email (#153, baseline §1k): the helpdesk's address and how much of the day's email limit is used, which are
// only shown, and the sender name and the "Powered by ChatNow" switch, which the owner changes. As in
// workspace-settings.ts, each function answers null to anyone but the workspace's owner.
import { eq } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "@/db/client";
import { organization } from "@/db/schema";
import { builtInAddress, defaultSenderName, emailsUsedToday, oneLine, senderNameOf } from "@/features/workspace-mail/workspace-mail";
import { isOwner, workspaceColumns, type StaffInWorkspace } from "@/features/workspaces/workspaces";
import type { Asking } from "./workspace-settings";

export type EmailSettingsValues = { senderName: string; poweredByOnEmails: boolean };
export type EmailSettingsErrors = { senderName?: string };

export type EmailSettings = EmailSettingsValues & {
  /** The built-in address of the subdomain the workspace has now. */
  address: string;
  /** How many of today's reply emails have gone, counted as the limit does. */
  usedToday: number;
};

async function mailingWorkspace(accounts: Db, id: string) {
  const [found] = await accounts.select(workspaceColumns).from(organization).where(eq(organization.id, id)).limit(1);
  if (!found) throw new Error(`Workspace ${id} not found.`);
  return found;
}

export async function emailSettings(accounts: Db, { staff, workspace, db }: Asking & Pick<StaffInWorkspace, "db">, now = new Date()): Promise<EmailSettings | null> {
  if (!isOwner(staff)) return null;
  const [found, usedToday] = await Promise.all([mailingWorkspace(accounts, workspace.id), emailsUsedToday(db, now)]);
  return { address: builtInAddress(found.slug), senderName: senderNameOf(found), poweredByOnEmails: found.poweredByOnEmails, usedToday };
}

const senderNameInput = z.string().min(1, { error: "Enter a sender name" }).max(60, { error: "Use 60 characters or fewer" });

/**
 * Saves both together, or nothing. The pre-filled name is not the owner's own, so it isn't stored: it goes on following
 * the workspace's name, and may be over 60 characters (owner, 25 Dec 2026). saved: the values as the page shows them.
 */
export async function saveEmailSettings(
  accounts: Db,
  { staff, workspace }: Asking,
  raw: EmailSettingsValues,
): Promise<{ ok: true; saved: EmailSettingsValues } | { ok: false; fieldErrors: EmailSettingsErrors } | null> {
  if (!isOwner(staff)) return null;
  const senderName = oneLine(raw.senderName);
  const { poweredByOnEmails } = raw;
  const prefilled = senderName === defaultSenderName((await mailingWorkspace(accounts, workspace.id)).name);
  const parsed = senderNameInput.safeParse(senderName);
  if (!prefilled && !parsed.success) return { ok: false, fieldErrors: { senderName: parsed.error.issues[0].message } };
  await accounts
    .update(organization)
    .set({ senderName: prefilled ? null : senderName, poweredByOnEmails })
    .where(eq(organization.id, workspace.id));
  return { ok: true, saved: { senderName, poweredByOnEmails } };
}
