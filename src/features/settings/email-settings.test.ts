// Settings, Email (#153, baseline §1k) against real Postgres (PGlite, in memory): the accounts database, and Acme's own
// for the count of today's emails.
import { eq, sql } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createPgliteDb, type Db } from "@/db/client";
import { organization } from "@/db/schema";
import { outgoingEmail } from "@/db/workspace-schema";
import { createWorkspaceDirectory, memoryServer, type WorkspaceDb } from "@/db/workspaces";
import { addMessage, createTicket } from "@/features/tickets/tickets";
import { emailSettings, saveEmailSettings } from "./email-settings";

let accounts: Db;
let acme: WorkspaceDb;

beforeAll(async () => {
  accounts = await createPgliteDb("memory://");
  await accounts.insert(organization).values([
    { id: "w-acme", name: "Acme", slug: "acme" },
    { id: "w-bolt", name: "Bolt", slug: "bolt" },
  ]);
  acme = await createWorkspaceDirectory({ accounts, servers: { eu: memoryServer() } }).open("w-acme");
});

beforeEach(async () => {
  await accounts.update(organization).set({ name: "Acme", slug: "acme", senderName: null, poweredByOnEmails: true }).where(eq(organization.id, "w-acme"));
  await acme.execute(sql`truncate customer, ticket, ticket_counter, message, ticket_event, outgoing_email, held_message`);
});

const as = (role: string) => ({
  staff: { role },
  workspace: { id: "w-acme" },
  get db() {
    return acme;
  },
});
const owner = as("owner");
const noon = new Date("2026-12-25T12:00:00Z");

const row = async (id: string) => (await accounts.select().from(organization).where(eq(organization.id, id)))[0];

describe("opening the Email page", () => {
  it("shows the built-in address, the pre-filled sender name, the switch on and nothing used today", async () => {
    expect(await emailSettings(accounts, owner, noon)).toEqual({
      address: "acme@mail.chatnow.help",
      senderName: "Acme Support",
      poweredByOnEmails: true,
      usedToday: 0,
    });
  });

  it("shows the address of the subdomain the workspace has now", async () => {
    await accounts.update(organization).set({ slug: "acme-help" }).where(eq(organization.id, "w-acme"));
    expect(await emailSettings(accounts, owner, noon)).toMatchObject({ address: "acme-help@mail.chatnow.help" });
  });

  it("counts the replies emailed since midnight UTC, and not one that failed", async () => {
    const made = await createTicket(
      acme,
      { staffId: "u-aisha", staff: [{ id: "u-aisha", name: "Aisha Khan" }] },
      { email: "tom@example.com", name: "Tom Baker", subject: "Where is my parcel", message: "Hello", priority: "normal", assignee: "" },
    );
    if (!made.ok) throw new Error("refused");
    const reply = async (state: "sent" | "failed", now: Date) => {
      const added = await addMessage(acme, { staffId: "u-aisha" }, made.id, { kind: "reply", body: "Hi", status: "pending" }, now);
      if (!added.ok) throw new Error("refused");
      await acme.update(outgoingEmail).set({ state }).where(eq(outgoingEmail.id, added.email!.id));
    };
    await reply("sent", new Date("2026-12-24T23:59:59Z"));
    await reply("sent", new Date("2026-12-25T00:00:00Z"));
    await reply("sent", new Date("2026-12-25T11:00:00Z"));
    await reply("failed", new Date("2026-12-25T11:30:00Z"));
    expect(await emailSettings(accounts, owner, noon)).toMatchObject({ usedToday: 2 });
  });

  it.each(["admin", "agent", "member"])("refuses a staff member whose role is %s", async (role) => {
    expect(await emailSettings(accounts, as(role), noon)).toBeNull();
  });
});

describe("saving the Email page", () => {
  const save = (senderName: string, poweredByOnEmails = true) => saveEmailSettings(accounts, owner, { senderName, poweredByOnEmails });

  it("saves the tidied sender name and the switch together, and nothing else", async () => {
    const [acmeBefore, boltBefore] = [await row("w-acme"), await row("w-bolt")];
    const saved = { senderName: "Acme Customer Care", poweredByOnEmails: false };
    expect(await save("  Acme  Customer Care ", false)).toEqual({ ok: true, saved });
    expect(await emailSettings(accounts, owner, noon)).toMatchObject(saved);
    expect(await row("w-acme")).toEqual({ ...acmeBefore, ...saved });
    expect(await row("w-bolt")).toEqual(boltBefore);
  });

  it("refuses an empty sender name and one over 60 characters, and then saves neither", async () => {
    expect(await save(" ", false)).toEqual({ ok: false, fieldErrors: { senderName: "Enter a sender name" } });
    expect(await save("a".repeat(61), false)).toEqual({ ok: false, fieldErrors: { senderName: "Use 60 characters or fewer" } });
    expect(await emailSettings(accounts, owner, noon)).toMatchObject({ senderName: "Acme Support", poweredByOnEmails: true });
    expect(await save("a")).toMatchObject({ ok: true });
    expect(await save("a".repeat(60))).toMatchObject({ ok: true });
  });

  it("leaves a pre-filled sender name following the workspace's name (owner, 25 Dec)", async () => {
    await save("Acme Support", false);
    await accounts.update(organization).set({ name: "Bolt" }).where(eq(organization.id, "w-acme"));
    expect(await emailSettings(accounts, owner, noon)).toMatchObject({ senderName: "Bolt Support", poweredByOnEmails: false });
  });

  it("accepts a pre-filled sender name over 60 characters (owner, 25 Dec)", async () => {
    const name = "A".repeat(60);
    await accounts.update(organization).set({ name }).where(eq(organization.id, "w-acme"));
    expect(await save(`${name} Support`, false)).toEqual({ ok: true, saved: { senderName: `${name} Support`, poweredByOnEmails: false } });
  });

  it.each(["admin", "agent", "member"])("refuses a staff member whose role is %s, and saves nothing", async (role) => {
    expect(await saveEmailSettings(accounts, as(role), { senderName: "Mine now", poweredByOnEmails: false })).toBeNull();
    expect(await emailSettings(accounts, owner, noon)).toMatchObject({ senderName: "Acme Support", poweredByOnEmails: true });
  });
});
