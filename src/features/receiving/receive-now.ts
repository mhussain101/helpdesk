import "server-only";
import { after } from "next/server";
import { getDb } from "@/db/client";
import { sendReceipt } from "@/features/workspace-mail/workspace-mail";
import { getWorkspaceDirectory } from "@/features/workspaces/directory";
import { createMailer, type IncomingEmail } from "@/lib/mailer";
import { lastEmailOf, receiveEmail, type Received } from "./receiving";

const deps = async () => ({ accounts: await getDb(), workspaces: await getWorkspaceDirectory() });

/** The Message-ID of ticket #number's last email, for the test page to answer (#149). */
export const lastEmailNow = async (to: string[], number: number) => lastEmailOf(await deps(), to, number);

/** Receives an email that has just come in (#148), from the mail service or the test page alike. Its receipt is sent after the answer. */
export async function receiveNow(email: IncomingEmail): Promise<Received[]> {
  const received = await receiveEmail(await deps(), email);
  for (const { db, workspace, receipt } of received) {
    if (receipt) after(() => sendReceipt({ db, workspace, mailer: createMailer() }, receipt));
  }
  return received;
}
