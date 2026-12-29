import "server-only";
import { randomUUID } from "node:crypto";
import { after } from "next/server";
import { getMainDb, getRegionDb } from "@/db/client";
import { sendNewsAfterwards } from "@/features/staff-mail/send-afterwards";
import { latestForwardingTest } from "@/features/settings/support-addresses";
import { builtInAddress, sendReceipt } from "@/features/workspace-mail/workspace-mail";
import { getWorkspaceDirectory } from "@/features/workspaces/directory";
import { createFileStore } from "@/lib/file-store";
import { createMailer, type DeliveredEmail, type IncomingEmail, type UndeliveredEmail } from "@/lib/mailer";
import { bounceLastReply, deliverLastReply, receiveBounce, receiveDelivery, type Bounced } from "./bounces";
import { lastEmailOf, receiveEmail, workspaceWithAddress, type Received } from "./receiving";

const deps = async () => ({ main: await getMainDb(), workspaces: await getWorkspaceDirectory() });

/** The Message-ID of ticket #number's last email, for the test page to answer (#149). */
export const lastEmailNow = async (to: string[], number: number) => lastEmailOf(await deps(), to, number);

/** Emails staff about a bounce (#154) after the answer. */
function tellOf(bounced: Bounced | null): Bounced | null {
  if (bounced) sendNewsAfterwards(bounced, bounced.news);
  return bounced;
}

/** Records that an email of ours couldn't be delivered (#151), as the mail service says. */
export const receiveBounceNow = async (email: UndeliveredEmail) => tellOf(await receiveBounce(await deps(), email));

/** Bounces the last reply on ticket #number, for this address or the customer's, for the test page (#151). */
export const bounceLastReplyNow = async (address: string, number: number, failed?: string) => tellOf(await bounceLastReply(await deps(), address, number, failed));

/** Records that an email of ours was delivered (#250), as the mail service says. */
export const receiveDeliveryNow = async (email: DeliveredEmail) => receiveDelivery(await deps(), email);

/** Delivers the last reply on ticket #number, for the test page (#250). */
export const deliverLastReplyNow = async (address: string, number: number) => deliverLastReply(await deps(), address, number);

/** Receives an email that has just come in (#148), from the mail service or the test page alike. Its receipt, and the emails to staff (#154), are sent after the answer. */
export async function receiveNow(email: IncomingEmail): Promise<Received[]> {
  const received = await receiveEmail({ ...(await deps()), regionDbs: getRegionDb, store: createFileStore() }, email);
  for (const { db, workspace, receipt, news } of received) {
    if (receipt) after(() => sendReceipt({ db, workspace, mailer: createMailer() }, receipt));
    sendNewsAfterwards({ db, workspace }, news);
  }
  return received;
}

/**
 * For the test page (#203): the latest forwarding test sent to this support address comes in at the workspace with this
 * built-in address, forwarded. Its name, or null: no such workspace, or no test was sent there.
 */
export async function forwardTestNow(address: string, supportAddress: string): Promise<string | null> {
  const found = await workspaceWithAddress(await deps(), address);
  const test = found && (await latestForwardingTest(found.db, supportAddress));
  if (!test) return null;
  await receiveNow({
    ...test,
    messageId: `<${randomUUID()}@example.com>`,
    to: [builtInAddress(found.workspace)],
    toList: [{ name: null, address: supportAddress }],
    ccList: [],
    from: { name: "ChatNow", address: "accounts@chatnow.help" },
    files: [],
    answers: [],
    automatic: null,
    verdict: null,
  });
  return found.workspace.name;
}
