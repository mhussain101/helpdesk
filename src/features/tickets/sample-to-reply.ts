// What the sheet "Reply to a sample ticket" shows (#90): the sample ticket's message, as the open ticket has it.
import type { WorkspaceDb } from "@/db/workspaces";
import { customerName } from "@/features/customers/customers";
import { getTicket, type ThreadMessage } from "./open-ticket";
import { isSampleTicket } from "./sample-ticket";

/** What "Reply to a sample ticket" shows of the sample ticket: who wrote, and their message as its thread has it. */
export type SampleToReply = { id: string; customer: string; message: ThreadMessage };

/** The sample ticket with this ID, for its sheet (#90); null for any other ticket, or an ID this workspace hasn't got. */
export async function sampleToReply(db: WorkspaceDb, id: string): Promise<SampleToReply | null> {
  const found = await getTicket(db, id);
  const message = found?.thread.find((entry) => entry.kind === "message");
  if (!found || !isSampleTicket(found) || !message) return null;
  return { id: found.id, customer: customerName(found.customer), message };
}
