// For tests of tickets, on the clean workspaces of acme.ts: who works at them, and a ticket that Aisha makes. No mocks.
import { eq } from "drizzle-orm";
import { customer, message, ticket, ticketEvent } from "@/db/workspace-schema";
import type { WorkspaceDb } from "@/db/workspaces";
import { createTicket, type NewTicketInput } from "@/features/tickets/new-ticket";
import { AISHA, staff } from "./acme";

/** For cleanAcmeEachTest(): Acme with Aisha and Ben, and Bolt with Bo. */
export const AISHA_BEN_AND_BOLT = {
  staff: [AISHA, { id: "u-ben", name: "Ben Ode", email: "ben@example.com", firstName: "Ben", surname: "Ode", role: "member" }],
  bolt: { staff: [{ id: "u-bolt", name: "Bo Lt", email: "bo@example.com", firstName: "Bo", surname: "Lt" }] },
};

export const blank: NewTicketInput = {
  email: "priya@example.com",
  name: "Priya Shah",
  subject: "Can't sign in",
  message: "I reset my password and now I can't sign in.",
  priority: "normal",
  assignee: "u-aisha",
};

/** Makes a ticket as Aisha that must be accepted, and returns it. */
export async function create(db: WorkspaceDb, values: Partial<NewTicketInput> = {}) {
  const result = await createTicket(db, { staffId: "u-aisha", staff }, { ...blank, ...values });
  if (!result.ok) throw new Error(`refused: ${JSON.stringify(result)}`);
  return result;
}

/** Moves a ticket's updated time back, an hour unless `to` is given, so a change that moves it shows. The only way a test moves time on a ticket. */
export const backdate = (db: WorkspaceDb, id: string, to = new Date(Date.now() - 3_600_000)) =>
  db.update(ticket).set({ updatedAt: to }).where(eq(ticket.id, id));

/** A customer from before names were required (#82), saved with only an email. */
export const addNameless = (db: WorkspaceDb, email: string) => db.insert(customer).values({ email });

export const rows = async (db: WorkspaceDb) => ({
  tickets: (await db.select().from(ticket)).length,
  customers: (await db.select().from(customer)).length,
  messages: (await db.select().from(message)).length,
  events: (await db.select().from(ticketEvent)).length,
});
