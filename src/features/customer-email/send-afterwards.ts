import "server-only";
import { after } from "next/server";
import { getMainDb } from "@/db/client";
import { liveChatNowMail } from "@/features/chatnow-email/live";
import { refuseOwnDomain } from "@/features/settings/own-domain";
import { tellOwner } from "@/features/settings/own-domain-emails";
import { createDnsLookup } from "@/lib/dns-lookup";
import { createFileStore } from "@/lib/file-store";
import { createMailer } from "@/lib/mailer";
import { send, type CustomerEmail, type MailService, type Sender } from "./customer-email";
import { workspaceIdOf } from "./sender";

// The only file that gives customer email the app's own mail service and file store. Replies and receipts are sent after the response
// from here; a login's email isn't, as whether one goes is itself decided only then (customer-logins/actions.ts).

type InWorkspace = Pick<Sender, "db" | "workspace">;

/** What sends any workspace's emails in the app, for the daily job. Throws when the mail service isn't set up. */
export function liveMailService(): MailService {
  const mailer = createMailer();
  return {
    mailer,
    store: createFileStore(),
    async domainRefused({ db, workspace: { region } }, domain) {
      const news = await refuseOwnDomain({ dns: createDnsLookup() }, { db, workspace: { id: await workspaceIdOf(db), region } }, domain);
      return news && (async () => tellOwner({ main: await getMainDb(), chatNow: liveChatNowMail() }, news));
    },
  };
}

/** What sends this workspace's, for an email that the caller waits for. */
export const liveSender = ({ db, workspace }: InWorkspace): Sender => ({ db, workspace, ...liveMailService() });

/**
 * Sends replies and receipts, one after another, once the response has gone, so nobody waits for the mail service. Takes what was
 * recorded as it is: none, or one that was refused, sends nothing. If this never finishes, a reply's line says "Not sent" within a minute.
 */
export function sendAfterResponse(inWorkspace: InWorkspace, emails: CustomerEmail<"reply" | "receipt"> | CustomerEmail<"reply" | "receipt">[] | null): void {
  const going = [emails ?? []].flat().filter((email) => !email.refused);
  if (going.length === 0) return;
  after(async () => {
    const by = liveSender(inWorkspace);
    for (const email of going) await send(by, email);
  });
}
