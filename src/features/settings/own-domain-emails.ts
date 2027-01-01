// What the owner is told of the business's own domain, by email from ChatNow (#205, #207; the words: docs/requirements/email-setup.md, "Emails
// to the owner about the domain").
import type { MainDb } from "@/db/client";
import * as list from "@/db/workspace-list";
import { user } from "@/db/workspace-schema";
import type { WorkspaceDb } from "@/db/workspaces";
import type { ChatNowMail } from "@/features/chatnow-email/chatnow-email";
import { builtInAddress } from "@/features/customer-email/built-in-address";
import { DAILY_EMAIL_LIMIT } from "@/features/customer-email/daily-limit";
import { replyAddressOf } from "@/features/customer-email/reply-address";
import { workspaceLink } from "@/features/tenancy/links";
import { isOwner } from "@/features/workspaces/permissions";
import { settingsOf } from "@/features/workspaces/workspaces";
import { emailBody, type Part } from "@/lib/email-body";

/** chatNow: what sends ChatNow's emails. main: where the workspace's subdomain is looked up. */
export type TellingDeps = { chatNow: ChatNowMail; main: MainDb };

/**
 * What happened to a workspace's domain, which its owner is told once. removed: it wasn't proven within its 7 days. broke: it was verified, and no
 * longer is. works: it is again. at: with the owner and the domain, what makes this news one of its own.
 */
export type OwnersNews = { db: WorkspaceDb; workspace: { id: string; region: string }; domain: string; what: "removed" | "broke" | "works"; at: Date };

type About = { domain: string; name: string; builtIn: string; replyAddress: string | null; button: Part };

function written(what: OwnersNews["what"], { domain, name, builtIn, replyAddress, button }: About): { subject: string; parts: Part[] } {
  switch (what) {
    case "removed":
      return {
        subject: `${domain} was removed from ${name}'s helpdesk`,
        parts: [`${domain} wasn't verified within 7 days, so we removed it. ${name}'s emails to customers still come from ${builtIn}.`, "You can add it again after 7 days.", button],
      };
    case "broke":
      return {
        subject: `${domain} is no longer verified for ${name}'s helpdesk`,
        parts: [
          `ChatNow can no longer send email as ${domain}, because its DNS records have changed.`,
          `Until they are back, ${name}'s emails to customers come from ${builtIn}, at most ${DAILY_EMAIL_LIMIT} a day. Settings shows which record is missing.`,
          button,
        ],
      };
    case "works":
      return {
        subject: `${domain} is verified again`,
        parts: replyAddress
          ? [`${name}'s emails to customers come from ${replyAddress} again.`]
          : [`To send ${name}'s emails to customers from it, add a support address at ${domain} and send it a test email.`, button],
      };
  }
}

/** Tells each owner, in an email of their own. Never throws: what it tells of is saved already, so nothing would try again. */
export async function tellOwner({ chatNow, main }: TellingDeps, { db, workspace, domain, what, at }: OwnersNews): Promise<void> {
  const { id, region } = workspace;
  try {
    const [{ name }, found, link, replyAddress] = [await settingsOf(db), await list.workspace(main, id), await workspaceLink(main, id, "/settings/email"), await replyAddressOf(db)];
    const builtIn = builtInAddress({ slug: found!.subdomain, region });
    const { subject, parts } = written(what, { domain, name, builtIn, replyAddress, button: { button: "Open email settings", link } });
    const content = { kind: "account" as const, whose: { db, workspace }, subject, ...emailBody(parts) };
    const owners = (await db.select({ id: user.id, email: user.email, role: user.role }).from(user)).filter(isOwner);
    await chatNow.send(owners.map((owner) => ({ ...content, to: owner.email, key: `domain-${what}/${owner.id}/${domain}/${at.getTime()}` })));
  } catch (error) {
    // Not the mail service, which ChatNow email answers for: a database that is down.
    console.error(`Email about an own domain not written (${what}). Workspace:`, id, String(error));
  }
}
