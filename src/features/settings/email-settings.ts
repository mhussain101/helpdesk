// Settings, Email (#153, baseline §1k): the helpdesk's address and how much of the day's email limit is used, which are
// only shown, and the sender name and the "Powered by ChatNow" switch, which the owner changes. As in
// workspace-settings.ts, each function answers null to anyone who may not change settings.
import { z } from "zod";
import { settings } from "@/db/workspace-schema";
import { builtInAddress } from "@/features/customer-email/built-in-address";
import { emailsToday } from "@/features/customer-email/customer-email";
import { defaultSenderName, senderNameOf } from "@/features/customer-email/sender";
import { oneLine } from "@/lib/email-body";
import { may } from "@/features/workspaces/permissions";
import { settingsOf, type StaffInWorkspace } from "@/features/workspaces/workspaces";
import type { Asking } from "./workspace-settings";

export type EmailSettingsValues = { senderName: string; poweredByOnEmails: boolean };
export type EmailSettingsErrors = { senderName?: string };

export type EmailSettings = EmailSettingsValues & {
  /** The built-in address of the subdomain the workspace has now. */
  address: string;
  /** How many of today's reply emails have gone, counted as the limit does. */
  usedToday: number;
};

export async function emailSettings(
  { staff, workspace, db }: Asking & { workspace: Pick<StaffInWorkspace["workspace"], "slug" | "region"> },
  now = new Date(),
): Promise<EmailSettings | null> {
  if (!may(staff, "settings")) return null;
  const [found, emails] = await Promise.all([settingsOf(db), emailsToday(db, now)]);
  return { address: builtInAddress(workspace), senderName: senderNameOf(found), poweredByOnEmails: found.poweredByOnEmails, usedToday: emails.used };
}

const senderNameInput = z.string().min(1, { error: "Enter a sender name" }).max(60, { error: "Use 60 characters or fewer" });

/**
 * Saves both together, or nothing. The pre-filled name is not the owner's own, so it isn't stored: it goes on following
 * the workspace's name, and may be over 60 characters (owner, 25 Dec 2026). saved: the values as the page shows them.
 */
export async function saveEmailSettings(
  { staff, db }: Asking,
  raw: EmailSettingsValues,
): Promise<{ ok: true; saved: EmailSettingsValues } | { ok: false; fieldErrors: EmailSettingsErrors } | null> {
  if (!may(staff, "settings")) return null;
  const senderName = oneLine(raw.senderName);
  const { poweredByOnEmails } = raw;
  const prefilled = senderName === defaultSenderName((await settingsOf(db)).name);
  const parsed = senderNameInput.safeParse(senderName);
  if (!prefilled && !parsed.success) return { ok: false, fieldErrors: { senderName: parsed.error.issues[0].message } };
  await db.update(settings).set({ senderName: prefilled ? null : senderName, poweredByOnEmails });
  return { ok: true, saved: { senderName, poweredByOnEmails } };
}
