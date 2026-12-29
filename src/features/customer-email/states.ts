// What the states of a recorded email (outgoing_email) mean, for the files of this folder alone.
import { and, eq, gt, inArray, lt, ne, or } from "drizzle-orm";
import { outgoingEmail, type EMAIL_KINDS, type EMAIL_STATES } from "@/db/workspace-schema";

export type Kind = (typeof EMAIL_KINDS)[number];
export type EmailState = (typeof EMAIL_STATES)[number];

/** A recorded email that is to be sent. attempt: which send of it this is; only the latest one sends. */
export type ToSend = { id: string; attempt: number };

/** Past this, a "sending" email counts as failed: whatever was sending it has stopped. */
const SENDING_FOR_MS = 60_000;
export const sendingSince = (now: Date) => new Date(now.getTime() - SENDING_FOR_MS);

/** The states "Send again" can start from; a "sending" one left too long shows as failed. */
export const UNSENT: EmailState[] = ["failed", "limit", "suspended"];

/** An email that can be sent again: refused, over the limit, to a customer who was suspended, or cut off while it was being sent. */
export const unsent = (now: Date) =>
  or(inArray(outgoingEmail.state, UNSENT), and(eq(outgoingEmail.state, "sending"), lt(outgoingEmail.updatedAt, sendingSince(now))));

/** An email being sent now. */
export const going = (now: Date) => and(eq(outgoingEmail.state, "sending"), gt(outgoingEmail.updatedAt, sendingSince(now)));

/** An email that went, or is being sent now. One that then couldn't be delivered went too. */
export const wentOrGoing = (now: Date) => or(inArray(outgoingEmail.state, ["sent", "bounced"]), going(now));

/** An email that went, is being sent, or failed and so waits for the daily job: any but those past a limit. */
export const notPastLimit = () => ne(outgoingEmail.state, "limit");

/** Still this send's to make: not sent already, nor taken over by a later one ("Send again"). */
export const stillToSend = ({ id, attempt }: ToSend) =>
  and(eq(outgoingEmail.id, id), eq(outgoingEmail.attempt, attempt), eq(outgoingEmail.state, "sending"));
