// Sending files through an upload link (#506), in the web form's two steps: the first says where they may be uploaded, and the second, once they
// are there, puts them on the ticket as one message from its customer. All or nothing: after any refusal nothing is kept and the link still
// works. Apart from upload-links.ts, which tickets import, as this puts a message on a ticket.
import { eq } from "drizzle-orm";
import { customer, ticket } from "@/db/workspace-schema";
import type { WorkspaceDb } from "@/db/workspaces";
import { FILES_NOT_UPLOADED, STORAGE_MAX_BYTES } from "@/features/files/file-rules";
import { fileKey, type FileDeps } from "@/features/files/files";
import { CANT_BE_SENT, keepUploads, openPass, publicFileName, startUploads, type PublicUploads, type WayIn } from "@/features/files/public-uploads";
import { whatFits } from "@/features/files/storage";
import { storageUsed } from "@/features/files/storage-used";
import { place, type Placed } from "@/features/tickets/place";
import { uploadLinkFileErrors } from "./upload-link-words";
import { hashOf, requestOf, useUp } from "./upload-links";

/** Each pass is good for one link, whose hash it has (owner, 1 Jan 2027, decision 188: 2 hours). */
const LINK_UPLOADS: WayIn = { signedAs: "upload link uploads", minutes: 120, errorsOf: uploadLinkFileErrors, ...CANT_BE_SENT };

/** gone: the link doesn't work. full: they don't fit in the workspace's storage. */
type NotSent = { state: "refused"; errors: string[] } | { state: "gone" } | { state: "full" };

const notUploaded: NotSent = { state: "refused", errors: [FILES_NOT_UPLOADED] };

/** "Send files" is pressed: where the browser may upload these, for 2 hours, or why not. Nothing is uploaded yet. */
export async function startSending(
  db: WorkspaceDb,
  files: FileDeps,
  token: string,
  asked: { name: string; size: number }[],
  now = new Date(),
): Promise<{ state: "uploads"; uploads: PublicUploads } | NotSent> {
  if (!(await requestOf(db, token, now))) return { state: "gone" };
  if (asked.length === 0) return { state: "refused", errors: ["Choose at least one file"] };
  const chosen = asked.map(({ name, size }) => ({ name: publicFileName(name), size }));
  const errors = uploadLinkFileErrors(chosen);
  if (errors.length > 0) return { state: "refused", errors };
  if (chosen.reduce((total, { size }) => total + size, await storageUsed(db, now)) > STORAGE_MAX_BYTES) return { state: "full" };
  try {
    return { state: "uploads", uploads: await startUploads(files, LINK_UPLOADS, hashOf(token), chosen, now) };
  } catch (error) {
    console.error("The file store failed:", files.workspace.id, String(error));
    return notUploaded;
  }
}

/**
 * Sends the files that were uploaded with this pass: checks what was really stored, then uses the link up and puts them on its ticket. count:
 * how many. placed: what is left to send, the emails to staff (sendPlaced).
 */
export async function sendFiles(db: WorkspaceDb, files: FileDeps, token: string, pass: string, now = new Date()): Promise<{ state: "sent"; count: number; placed: Placed } | NotSent> {
  const link = await requestOf(db, token, now);
  if (!link) return { state: "gone" };
  const { ticketId, number, customerId } = link;
  const opened = openPass(files, LINK_UPLOADS, pass, now);
  if (opened?.goodFor !== hashOf(token)) return notUploaded;

  let result: Awaited<ReturnType<typeof sendFiles>> = { state: "gone" };
  // Copied and checked before the ticket is locked, as staff's are: 50 MB files and HEIC pictures take a while.
  const checked = await keepUploads(files, LINK_UPLOADS, opened, (id) => fileKey(files, ticketId, id), async (kept) => {
    result = await db.transaction(async (tx) => {
      const { leftOut } = await whatFits(tx, kept, now);
      // The customer before the ticket, as markAsSpam locks them. Then the link is looked at again: by now it may have been used, or have ended.
      await tx.select({ id: customer.id }).from(customer).where(eq(customer.id, customerId)).for("no key update");
      await tx.select({ id: ticket.id }).from(ticket).where(eq(ticket.id, ticketId)).for("update");
      const still = await requestOf(tx, token, now);
      if (still?.customerId !== customerId) return { state: "gone" as const };
      if (leftOut.length > 0) return { state: "full" as const };
      if (!(await useUp(tx, token, now))) return { state: "gone" as const };
      const placed = await place(tx, files, { by: "upload_link", customerId, ticket: { id: ticketId, number }, files: kept }, { now, provesAddress: false });
      return { state: "sent" as const, count: kept.length, placed };
    });
    return result.state === "sent" ? kept : null;
  });
  return checked.ok ? result : { state: "refused", errors: checked.errors };
}
