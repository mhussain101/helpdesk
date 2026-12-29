// For tests of tickets: two workspaces, Acme with Aisha and Ben, and Bolt, against real Postgres: PGlite in memory for the main
// database and for each workspace's own database, as the app makes them (ADR-0002). No mocks.
import { eq } from "drizzle-orm";
import { beforeEach } from "vitest";
import { createPgliteMainDb, type MainDb } from "@/db/client";
import { customer, message, ticket, ticketEvent } from "@/db/workspace-schema";
import { createWorkspaceDirectory, memoryServer, type WorkspaceDb } from "@/db/workspaces";
import { REGIONS } from "@/lib/regions";
import { makeWorkspace } from "@/test/workspaces";
import { createTicket, workspaceStaff, type NewTicketInput, type StaffMember } from "@/features/tickets/tickets";

export let main: MainDb;
export let acme: WorkspaceDb;
export let bolt: WorkspaceDb;
export let staff: StaffMember[];

/** Call at the top of a test file: before each test, makes both workspaces anew. */
export function newWorkspacesEachTest() {
  beforeEach(async () => {
    main = await createPgliteMainDb("memory://");
    const workspaces = createWorkspaceDirectory({ main, servers: { [REGIONS[0].code]: memoryServer() } });
    acme = await makeWorkspace({ main, workspaces }, { id: "w-acme", name: "Acme", slug: "acme" }, [
      { id: "u-aisha", name: "Aisha Khan", email: "aisha@example.com", firstName: "Aisha", surname: "Khan" },
      { id: "u-ben", name: "Ben Ode", email: "ben@example.com", firstName: "Ben", surname: "Ode", role: "member" },
    ]);
    bolt = await makeWorkspace({ main, workspaces }, { id: "w-bolt", name: "Bolt", slug: "bolt" }, [{ id: "u-bolt", name: "Bo Lt", email: "bo@example.com", firstName: "Bo", surname: "Lt" }]);
    staff = await workspaceStaff(acme);
  });
}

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
