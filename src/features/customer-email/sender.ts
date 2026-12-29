// Who an email to a customer is from, and which workspace such an address belongs to. Every email comes from the workspace's own
// reply address (#206), or else its built-in one, under its sender name (#153).
import { eq } from "drizzle-orm";
import type { RegionDbs } from "@/db/client";
import { provenSupportAddress } from "@/db/schema";
import { workspace as listed } from "@/db/workspace-list";
import { workspaceIdentity } from "@/db/workspace-schema";
import type { MainDb } from "@/db/client";
import type { WorkspaceDb, WorkspaceDirectory } from "@/db/workspaces";
import { findPublicWorkspace, settingsOf, type PublicWorkspace } from "@/features/workspaces/workspaces";
import { emailBody, oneLine, type Part } from "@/lib/email-body";
import type { FileStore } from "@/lib/file-store";
import type { HandOverDeps } from "@/lib/hand-over";
import type { Attachment, Mail } from "@/lib/mailer";
import { REGIONS } from "@/lib/regions";
import { builtInAddress, subdomainOfAddress } from "./built-in-address";
import { replyAddressOf } from "./reply-address";

const CHATNOW_URL = "https://chatnow.help";

/**
 * What sending takes: the workspace's own database, its subdomain and data region, the mail service, and where its files are. domainRefused: told
 * when the mail service refuses an email because the workspace's own domain isn't verified any more (#207), so that emails no longer come from it. What
 * it returns tells the owner, once the email has gone.
 */
export type Sender = HandOverDeps & {
  db: WorkspaceDb;
  workspace: { slug: string; region: string };
  store: FileStore;
  domainRefused(inWorkspace: Pick<Sender, "db" | "workspace">, domain: string): Promise<(() => Promise<void>) | null>;
};

/** What sends any workspace's emails: a Sender without the workspace. */
export type MailService = Omit<Sender, "db" | "workspace">;

/** What writes an email, or null when it isn't to be sent any more. */
export type Written = Promise<(() => Promise<Mail>) | null>;

/** The sender name of a workspace whose owner hasn't typed their own. */
export const defaultSenderName = (workspaceName: string) => oneLine(`${workspaceName} Support`);

/** The name customers see on a workspace's emails, and that signs them. */
export const senderNameOf = (workspace: { name: string; senderName: string | null }) => workspace.senderName ?? defaultSenderName(workspace.name);

/** What a workspace's emails say of it. poweredBy: the switch in Settings, Email (#153). */
export type From = { address: string; name: string; region: string; poweredBy: boolean };

export async function fromOf({ db, workspace }: Pick<Sender, "db" | "workspace">): Promise<From> {
  const [saved, replyAddress] = await Promise.all([settingsOf(db), replyAddressOf(db)]);
  return { address: replyAddress ?? builtInAddress(workspace), name: senderNameOf(saved), region: workspace.region, poweredBy: saved.poweredByOnEmails };
}

/** The workspace's ID, which its files are kept under. */
export async function workspaceIdOf(db: Pick<WorkspaceDb, "select">): Promise<string> {
  const [{ id }] = await db.select({ id: workspaceIdentity.workspaceId }).from(workspaceIdentity);
  return id;
}

/** main: the main database, which knows which workspace has a subdomain. */
export type FindingDeps = { main: MainDb; workspaces: WorkspaceDirectory };

/**
 * The workspace with this built-in address, or null: nobody's, or one at another data region's mail domain (#189), such as
 * a UK workspace's subdomain at the EU's.
 */
export async function workspaceWithAddress(deps: FindingDeps, address: string, now = new Date()): Promise<PublicWorkspace | null> {
  const subdomain = subdomainOfAddress(address);
  const found = subdomain ? await findPublicWorkspace(deps, subdomain, now) : null;
  return found && subdomainOfAddress(address, found.workspace.region) ? found : null;
}

/** As FindingDeps, and the region databases, which know whose a support address is. */
export type FindingSenderDeps = FindingDeps & { regionDbs: RegionDbs };

/**
 * The workspace that an email from this address was sent for: that with the built-in address, or the one that has shown the support address to be
 * its own (#203), in any data region. Null for nobody's, which one is again once it is removed.
 */
export async function workspaceSendingFrom(deps: FindingSenderDeps, address: string): Promise<PublicWorkspace | null> {
  if (subdomainOfAddress(address) !== null) return workspaceWithAddress(deps, address);
  for (const { code } of REGIONS) {
    const [proven] = await (await deps.regionDbs(code)).select().from(provenSupportAddress).where(eq(provenSupportAddress.address, address.trim().toLowerCase()));
    const found = proven && (await listed(deps.main, proven.workspaceId));
    if (found) return findPublicWorkspace(deps, found.subdomain);
  }
  return null;
}

/** "Acme Support <acme@mail.chatnow.help>", the name in quotes when it has a character that needs them (RFC 5322). */
function fromLine({ name, address }: From): string {
  const bare = /^[\p{L}\p{M}\p{N} !#$%&'*+\-/=?^_`{|}~]*$/u.test(name);
  return `${bare ? name : `"${name.replace(/["\\]/g, "\\$&")}"`} <${address}>`;
}

/** The headers that put an email under those it answers, the latest last. A Message-ID is its sender's to write: only a real one is used. */
function answering(messageIds: (string | null)[]): Record<string, string> {
  const real = [...new Set(messageIds)].filter((id) => id !== null && /^<[!-;=?-~]+>$/.test(id));
  return real.length > 0 ? { "In-Reply-To": real.at(-1)!, References: real.join(" ") } : {};
}

/**
 * Every email to a customer (baseline §1k "Wording for part 3a"): from the workspace, its parts, then "Powered by
 * ChatNow" unless the owner switched it off (#153). automatic: for one that goes by itself, the mark that tells other systems not to answer it (#150, RFC 3834).
 */
export function mailFrom(
  from: From,
  email: { to: string; cc?: string[]; mailMessageId: string; subject: string; parts: Part[]; attachments?: Attachment[]; answers?: (string | null)[]; automatic?: "auto-replied" | "auto-generated" },
): Mail {
  const poweredBy = { text: `Powered by ChatNow: ${CHATNOW_URL}`, html: `Powered by <a href="${CHATNOW_URL}">ChatNow</a>` };
  return {
    to: email.to,
    ...(email.cc?.length && { cc: email.cc }),
    region: from.region,
    from: fromLine(from),
    replyTo: from.address,
    subject: email.subject,
    headers: { "Message-ID": email.mailMessageId, ...answering(email.answers ?? []), ...(email.automatic && { "Auto-Submitted": email.automatic }) },
    ...(email.attachments && { attachments: email.attachments }),
    ...emailBody(email.parts, from.poweredBy ? poweredBy : null),
  };
}
