// ChatNow email (#460, spec #457): an email ChatNow itself sends from its own address, to staff about a ticket, about an
// account, or as a forwarding test. A sender says who it is for, its words, its kind and whose it is. Here are the three tries,
// the key that makes them one email, the "automatic" mark, the count in the workspace's totals, the record for a bounce and the
// log line when it couldn't go. A mail problem never breaks the caller.
import type { RegionDbs } from "@/db/client";
import { sentStaffEmail } from "@/db/schema";
import type { WorkspaceDb } from "@/db/workspaces";
import { countEmails } from "@/features/email-counts/email-counts";
import { handOver, type HandOverDeps } from "@/lib/hand-over";

/** The three counts of a ChatNow email. */
export type ChatNowEmailKind = "staff" | "account" | "forwarding_test";

/**
 * A workspace's, by its database, its ID and its data region: one that the mail service takes is counted and remembered for its
 * bounce. Or nobody's, sent from this data region, and then it is neither.
 */
export type Whose =
  | { db: WorkspaceDb; workspace: { id: string; region: string }; noWorkspaceIn?: never }
  | { noWorkspaceIn: string; db?: never; workspace?: never };

export type ChatNowEmail = {
  to: string;
  subject: string;
  text: string;
  html: string;
  kind: ChatNowEmailKind;
  /** Names this one email and no other, the same for each of its tries. It holds no secret and no email address. */
  key: string;
  whose: Whose;
  // ChatNow's own address and its own mark, always.
  from?: never;
  replyTo?: never;
  headers?: never;
};

/** Whether the mail service took it, and then the service's ID for it. */
export type ChatNowAnswer = { taken: true; serviceId: string | null } | { taken: false };

export type ChatNowMail = {
  /**
   * Sends each on its own, one after another, and answers for each in their order. One that can't go doesn't stop the rest. It is
   * done once those taken are counted, and no count holds up the next email. Never throws for a mail problem.
   */
  send(emails: ChatNowEmail[]): Promise<ChatNowAnswer[]>;
};

/** deps: the mail service, and the region databases, which remember for a bounce. In the app: liveChatNowMail() (live.ts). */
export function chatNowMail(deps: HandOverDeps & { regionDbs: RegionDbs }): ChatNowMail {
  return {
    async send(emails) {
      const answers: ChatNowAnswer[] = [];
      const counting: Promise<void>[] = [];
      for (const { to, subject, text, html, kind, key, whose } of emails) {
        try {
          const taken = await handOver(deps, {
            to,
            subject,
            text,
            html,
            region: whose.workspace ? whose.workspace.region : whose.noWorkspaceIn,
            idempotencyKey: key,
            // Other systems don't answer it, and one forwarded to a helpdesk's address is held there, so no loop starts (#150).
            // The forwarding test has to be forwarded, so it has none (#203).
            ...(kind !== "forwarding_test" && { headers: { "Auto-Submitted": "auto-generated" } }),
          });
          answers.push({ taken: true, serviceId: taken.id });
          if (whose.workspace) counting.push(countAndRemember(deps.regionDbs, whose, kind, taken.id));
        } catch (error) {
          const where = whose.workspace ? `Workspace: ${whose.workspace.id}` : `Region: ${whose.noWorkspaceIn}`;
          // A mail service's error can name the address.
          console.error(`ChatNow email not sent (${kind}). ${where}`, String(error).replace(/\S+@\S+/g, "[address]"));
          answers.push({ taken: false });
        }
      }
      await Promise.all(counting);
      return answers;
    },
  };
}

/**
 * Counts a workspace's email, to one address, that the mail service took, and remembers it for its bounce (email-counts/staff-emails.ts). serviceId:
 * the service's ID for it. Never throws: what fails is logged.
 */
async function countAndRemember(regionDbs: RegionDbs, { db, workspace }: Extract<Whose, { db: WorkspaceDb }>, kind: ChatNowEmailKind, serviceId: string | null): Promise<void> {
  const remember = async () => {
    if (!serviceId) return;
    try {
      await (await regionDbs(workspace.region)).insert(sentStaffEmail).values({ serviceId, workspaceId: workspace.id, sentAt: new Date() }).onConflictDoNothing();
    } catch (error) {
      console.error(`ChatNow email not remembered for its bounce (${kind}). Workspace:`, workspace.id, String(error));
    }
  };
  await Promise.all([countEmails(db, kind, 1), remember()]);
}
