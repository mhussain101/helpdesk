import "server-only";
import { after } from "next/server";
import { getDb } from "@/db/client";
import { sendReceipt } from "@/features/workspace-mail/workspace-mail";
import { getWorkspaceDirectory } from "@/features/workspaces/directory";
import { createMailer, type IncomingEmail, type UndeliveredEmail } from "@/lib/mailer";
import { bounceLastReply, receiveBounce } from "./bounces";
import { lastEmailOf, receiveEmail, type Received } from "./receiving";

const deps = async () => ({ accounts: await getDb(), workspaces: await getWorkspaceDirectory() });

/** The Message-ID of ticket #number's last email, for the test page to answer (#149). */
export const lastEmailNow = async (to: string[], number: number) => lastEmailOf(await deps(), to, number);

/** Records that an email of ours couldn't be delivered (#151), as the mail service says. */
export const receiveBounceNow = async (email: UndeliveredEmail) => receiveBounce(await deps(), email);

/** Bounces the last reply on ticket #number, for the test page (#151). */
export const bounceLastReplyNow = async (address: string, number: number) => bounceLastReply(await deps(), address, number);

/** Receives an email that has just come in (#148), from the mail service or the test page alike. Its receipt is sent after the answer. */
export async function receiveNow(email: IncomingEmail): Promise<Received[]> {
  const received = await receiveEmail(await deps(), email);
  for (const { db, workspace, receipt } of received) {
    if (receipt) after(() => sendReceipt({ db, workspace, mailer: createMailer() }, receipt));
  }
  return received;
}
