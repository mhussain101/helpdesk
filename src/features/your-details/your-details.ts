// "Your details" (#81, baseline §1e): a staff member changes their own first name, surname and phone, with
// onboarding's rules and words, and whether they are emailed about tickets (#154). The email isn't changed here and the team size isn't shown. Each function takes the
// signed-in person's own id, never one from the form, so nobody can change another person's details.
import { eq } from "drizzle-orm";
import { user } from "@/db/workspace-schema";
import type { WorkspaceDb } from "@/db/workspaces";
import { parseNames, type NameErrors } from "@/features/onboarding/onboarding";
import { parsePhone, shownPhone } from "@/lib/phone";

export type Details = {
  firstName: string;
  surname: string;
  /** A saved phone as the field shows it again, with its own country; null when none was given. */
  phone: { country: string; number: string } | null;
  /** Whether they are emailed about new tickets, customers' replies and bounces (#154). */
  ticketEmails: boolean;
};

export async function getDetails(db: WorkspaceDb, userId: string): Promise<Details> {
  const [found] = await db
    .select({ firstName: user.firstName, surname: user.surname, phone: user.phone, ticketEmails: user.ticketEmails })
    .from(user)
    .where(eq(user.id, userId))
    .limit(1);
  if (!found) throw new Error(`Person ${userId} not found.`);
  return {
    firstName: found.firstName ?? "",
    surname: found.surname ?? "",
    phone: found.phone ? shownPhone(found.phone) : null,
    ticketEmails: found.ticketEmails,
  };
}

export type DetailsErrors = NameErrors & { number?: string };

/** Saves all of it together, or nothing: every bad field gets its message. An empty number removes the phone. */
export async function saveDetails(
  db: WorkspaceDb,
  userId: string,
  raw: { firstName: string; surname: string; country: string; number: string; ticketEmails: boolean },
): Promise<{ ok: true } | { ok: false; fieldErrors: DetailsErrors }> {
  const names = parseNames(raw);
  const phone = parsePhone(raw.country, raw.number);
  if (!names.ok || !phone.ok) {
    return { ok: false, fieldErrors: { ...(names.ok ? {} : names.fieldErrors), ...(phone.ok ? {} : { number: phone.error }) } };
  }
  const { firstName, surname } = names;
  await db
    .update(user)
    .set({ firstName, surname, name: `${firstName} ${surname}`, phone: phone.phone, ticketEmails: raw.ticketEmails, updatedAt: new Date() })
    .where(eq(user.id, userId));
  return { ok: true };
}
