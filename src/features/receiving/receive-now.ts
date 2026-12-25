import "server-only";
import { after } from "next/server";
import { getDb } from "@/db/client";
import { sendReceipt } from "@/features/workspace-mail/workspace-mail";
import { getWorkspaceDirectory } from "@/features/workspaces/directory";
import { createMailer, type IncomingEmail } from "@/lib/mailer";
import { receiveEmail, type Received } from "./receiving";

/** Receives an email that has just come in (#148), from the mail service or the test page alike. Its receipt is sent after the answer. */
export async function receiveNow(email: IncomingEmail): Promise<Received[]> {
  const received = await receiveEmail({ accounts: await getDb(), workspaces: await getWorkspaceDirectory() }, email);
  for (const { db, workspace, receipt } of received) {
    if (receipt) after(() => sendReceipt({ db, workspace, mailer: createMailer() }, receipt));
  }
  return received;
}
