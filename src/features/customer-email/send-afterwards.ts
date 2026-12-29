import "server-only";
import { after } from "next/server";
import { createFileStore } from "@/lib/file-store";
import { createMailer } from "@/lib/mailer";
import { send, type CustomerEmail, type Sender } from "./customer-email";

// The only file that gives customer email the app's own mail service and file store, and that knows Next.js's after().

type InWorkspace = Pick<Sender, "db" | "workspace">;

/** What sends a workspace's emails in the app: for one that the caller waits for, and the daily job's. */
export const liveSender = ({ db, workspace }: InWorkspace): Sender => ({ db, workspace, mailer: createMailer(), store: createFileStore() });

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
