// Workspace mail (#142, baseline §1k) against real Postgres: PGlite in memory, with a mail service that records what
// it is given and can be told to fail.
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createPgliteDb, type Db } from "@/db/client";
import { member, organization, user } from "@/db/schema";
import { customer, message, outgoingEmail, ticket } from "@/db/workspace-schema";
import { createWorkspaceDirectory, memoryServer, type WorkspaceDb } from "@/db/workspaces";
import { addMessage, changeCustomer, createTicket, deleteTicket, getTicket, makeSampleTicket, type StaffMember } from "@/features/tickets/tickets";
import type { Mail } from "@/lib/mailer";
import { claimReplyAgain, sendReply, type ReplyMailDeps } from "./workspace-mail";

const MINUTE = 60_000;
const staff: StaffMember[] = [{ id: "u-aisha", name: "Aisha Khan" }];
const aisha = { staffId: "u-aisha", staff };

let accounts: Db;
let acme: WorkspaceDb;
let openBolt: () => Promise<WorkspaceDb>;
/** Every try, whether or not the mail service took it; and how many of the next ones it refuses. */
let tries: Mail[];
let refuse: number;
let deps: ReplyMailDeps;

beforeEach(async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  accounts = await createPgliteDb("memory://");
  await accounts.insert(organization).values([
    { id: "w-acme", name: "Acme", slug: "acme" },
    { id: "w-bolt", name: "Bolt", slug: "bolt" },
  ]);
  await accounts.insert(user).values([
    { id: "u-aisha", name: "Aisha Khan", email: "aisha@example.com", firstName: "Aisha", surname: "Khan" },
    { id: "u-ben", name: "Ben Ode", email: "ben@example.com", firstName: "Ben", surname: "Ode" },
  ]);
  await accounts.insert(member).values([{ id: "m-1", organizationId: "w-acme", userId: "u-aisha", role: "owner" }]);
  const workspaces = createWorkspaceDirectory({ accounts, servers: { eu: memoryServer() } });
  acme = await workspaces.open("w-acme");
  openBolt = () => workspaces.open("w-bolt");
  tries = [];
  refuse = 0;
  deps = {
    accounts,
    db: acme,
    workspace: { name: "Acme", slug: "acme" },
    mailer: {
      async send(mail) {
        tries.push(mail);
        if (refuse > 0) {
          refuse -= 1;
          throw new Error("The mail service is down");
        }
        return { id: `service-${tries.length}` };
      },
    },
    pause: async () => {},
  };
});

async function newTicket(values: Partial<{ email: string; subject: string }> = {}): Promise<string> {
  const made = await createTicket(acme, aisha, {
    email: "tom@example.com",
    name: "Tom Baker",
    subject: "Where is my parcel",
    message: "It was due on Monday.",
    priority: "normal",
    assignee: "",
    ...values,
  });
  if (!made.ok) throw new Error("refused");
  return made.id;
}

/** Adds a public reply, without sending its email yet. */
async function reply(id: string, body = "It's on its way.", staffId = "u-aisha") {
  const result = await addMessage(acme, { staffId }, id, { kind: "reply", body, status: "pending" });
  if (!result.ok) throw new Error("refused");
  return result.email;
}

/** The delivery of each public reply on the ticket, oldest first. */
const deliveries = async (id: string, now?: Date) =>
  (await getTicket(acme, id, now))!.thread.flatMap((entry) => (entry.kind === "message" && entry.type === "reply" ? [entry.delivery] : []));
const replyId = async (id: string) => (await acme.select().from(message).where(eq(message.ticketId, id))).find((m) => m.kind === "reply")!.id;

/** Presses "Send again" on the ticket's first reply. */
async function sendAgain(id: string, now?: Date) {
  const email = await claimReplyAgain(acme, await replyId(id), now);
  if (email) await sendReply(deps, email);
  return email;
}

describe("a public reply's email", () => {
  it("comes from the built-in address, holds only the reply and its sign-off, and is recorded as sent", async () => {
    const id = await newTicket();
    const email = await reply(id, "It's on its way.\nTrack it <here> & relax.");
    expect(await deliveries(id)).toEqual([{ state: "sending", to: "tom@example.com" }]);
    await sendReply(deps, email!);

    expect(tries).toHaveLength(1);
    const [mail] = tries;
    expect(mail).toMatchObject({
      to: "tom@example.com",
      from: "Acme Support <acme@mail.chatnow.help>",
      replyTo: "acme@mail.chatnow.help",
      subject: "Re: Where is my parcel [#1]",
      text: "It's on its way.\nTrack it <here> & relax.\n\nAisha\nAcme Support\n\nPowered by ChatNow: https://chatnow.help",
    });
    expect(mail.html).toContain("It&#39;s on its way.<br>Track it &lt;here&gt; &amp; relax.");
    expect(mail.html).toContain("Aisha<br>Acme Support");
    expect(mail.html).toContain('Powered by <a href="https://chatnow.help"');
    expect(mail.html).toContain("-apple-system, &quot;Segoe UI&quot;, Roboto, sans-serif");
    expect(mail.html + mail.text).not.toContain("It was due on Monday.");

    const [row] = await acme.select().from(outgoingEmail);
    expect(row).toMatchObject({ ticketId: id, state: "sent", to: "tom@example.com", serviceId: "service-1" });
    expect(row.mailMessageId).toMatch(/^<[0-9a-f-]{36}@mail\.chatnow\.help>$/);
    expect(mail.headers).toEqual({ "Message-ID": row.mailMessageId });
    expect(await deliveries(id)).toEqual([{ state: "sent", to: "tom@example.com" }]);
  });

  it("is signed by whoever wrote the reply, and quotes a workspace name an address can't hold bare", async () => {
    deps.workspace = { name: 'Acme, "Best" Ltd.', slug: "acme" };
    await sendReply(deps, (await reply(await newTicket(), "Hello", "u-ben"))!);
    expect(tries[0].from).toBe('"Acme, \\"Best\\" Ltd. Support" <acme@mail.chatnow.help>');
    expect(tries[0].text).toContain('\n\nBen\nAcme, "Best" Ltd. Support\n\n');
    expect(tries[0].html).toContain("Acme, &quot;Best&quot; Ltd. Support");
  });

  it("each has its own Message-ID", async () => {
    const id = await newTicket();
    await sendReply(deps, (await reply(id))!);
    await sendReply(deps, (await reply(id, "And another thing"))!);
    expect(new Set(tries.map((mail) => mail.headers!["Message-ID"])).size).toBe(2);
  });

  it("is tried three times, as the same email, and counts as sent if the third works", async () => {
    const id = await newTicket();
    refuse = 2;
    await sendReply(deps, (await reply(id))!);
    expect(tries).toHaveLength(3);
    // One key for the three, so a try that was taken but timed out isn't delivered twice.
    expect(tries[0].idempotencyKey).toBeTruthy();
    expect(tries[1]).toEqual(tries[0]);
    expect(tries[2]).toEqual(tries[0]);
    expect(await deliveries(id)).toEqual([{ state: "sent", to: "tom@example.com" }]);
  });

  it("after three failures the reply and its status stay, and it says it wasn't sent", async () => {
    const id = await newTicket();
    refuse = 3;
    await sendReply(deps, (await reply(id))!);
    expect(tries).toHaveLength(3);
    const open = (await getTicket(acme, id))!;
    expect(open.status).toBe("pending");
    expect(open.thread.map((entry) => entry.kind)).toEqual(["message", "created", "message", "changed"]);
    expect(await deliveries(id)).toEqual([{ state: "failed", to: "tom@example.com" }]);
  });

  it("is not sent a second time by a repeated call", async () => {
    const email = (await reply(await newTicket()))!;
    await sendReply(deps, email);
    await sendReply(deps, email);
    expect(tries).toHaveLength(1);
  });
});

describe("Send again", () => {
  it("sends the same reply once more and updates its line, leaving the ticket as it was", async () => {
    const id = await newTicket();
    refuse = 3;
    await sendReply(deps, (await reply(id))!);
    const before = (await getTicket(acme, id))!;
    expect(await sendAgain(id)).not.toBeNull();
    expect(tries).toHaveLength(4);
    expect(tries[3]).toEqual({ ...tries[0], idempotencyKey: tries[3].idempotencyKey });
    expect(tries[3].idempotencyKey).not.toBe(tries[0].idempotencyKey);
    const after = (await getTicket(acme, id))!;
    expect(await deliveries(id)).toEqual([{ state: "sent", to: "tom@example.com" }]);
    expect(after.updatedAt).toEqual(before.updatedAt);
    expect(after.thread).toHaveLength(before.thread.length);
  });

  it("does nothing for a reply that was sent or is being sent, and pressed twice at once sends once", async () => {
    const id = await newTicket();
    const email = (await reply(id))!;
    expect(await sendAgain(id)).toBeNull();
    refuse = 3;
    await sendReply(deps, email);
    const presses = await Promise.all([sendAgain(id), sendAgain(id)]);
    expect(presses.filter(Boolean)).toHaveLength(1);
    expect(tries).toHaveLength(4);
    expect(await sendAgain(id)).toBeNull();
    expect(tries).toHaveLength(4);
  });

  it("goes to the customer's address now: a corrected one, or the ticket's new customer's", async () => {
    const id = await newTicket();
    refuse = 6;
    await sendReply(deps, (await reply(id))!);
    await acme.update(customer).set({ email: "tom.baker@example.com" });
    await sendAgain(id);
    expect(await deliveries(id)).toEqual([{ state: "failed", to: "tom.baker@example.com" }]);
    await changeCustomer(acme, aisha, id, { email: "sam@example.com", name: "Sam Lee" });
    await sendAgain(id);
    expect(tries.at(-1)!.to).toBe("sam@example.com");
    expect(await deliveries(id)).toEqual([{ state: "sent", to: "sam@example.com" }]);
  });

  it("is refused on a deleted ticket, for an unknown reply, and from another workspace", async () => {
    const id = await newTicket();
    refuse = 3;
    await sendReply(deps, (await reply(id))!);
    const failed = await replyId(id);
    expect(await claimReplyAgain(await openBolt(), failed)).toBeNull();
    expect(await claimReplyAgain(acme, "not-an-id")).toBeNull();
    await deleteTicket(acme, { staffId: "u-aisha", role: "owner" }, id);
    expect(await claimReplyAgain(acme, failed)).toBeNull();
  });
});

describe("a reply left Sending", () => {
  it("for over a minute shows Not sent, and can be sent again", async () => {
    const id = await newTicket();
    const lost = (await reply(id))!;
    const soon = new Date(Date.now() + MINUTE / 2);
    const later = new Date(Date.now() + MINUTE + 5_000);
    expect(await deliveries(id, soon)).toEqual([{ state: "sending", to: "tom@example.com" }]);
    expect(await sendAgain(id, soon)).toBeNull();
    expect(await deliveries(id, later)).toEqual([{ state: "failed", to: "tom@example.com" }]);
    expect(await sendAgain(id, later)).not.toBeNull();
    expect(await deliveries(id, later)).toEqual([{ state: "sent", to: "tom@example.com" }]);
    // The first press, should it wake up now, sends nothing.
    await sendReply(deps, lost);
    expect(tries).toHaveLength(1);
  });
});

describe("what is never emailed", () => {
  it("a reply from before replies were emailed", async () => {
    const id = await newTicket();
    await acme.insert(message).values({ ticketId: id, kind: "reply", addedBy: "u-aisha", body: "An old one" });
    expect(await deliveries(id)).toEqual([null]);
    expect(await sendAgain(id)).toBeNull();
  });

  it("a reply to the sample customer, on the sample ticket or any other", async () => {
    const { id } = (await makeSampleTicket(acme, { ownerId: "u-aisha" }))!;
    expect(await reply(id)).toBeUndefined();
    expect(await deliveries(id)).toEqual([null]);
    expect(await sendAgain(id)).toBeNull();
    expect(await reply(await newTicket({ email: "Sample.Customer@example.com" }))).toBeUndefined();
    expect(await acme.select().from(outgoingEmail)).toEqual([]);
  });

  it("a failed reply on a ticket since moved to the sample customer", async () => {
    await makeSampleTicket(acme, { ownerId: "u-aisha" });
    const id = await newTicket();
    refuse = 3;
    await sendReply(deps, (await reply(id))!);
    await changeCustomer(acme, aisha, id, { email: "sample.customer@example.com", name: "" });
    expect(await deliveries(id)).toEqual([null]);
    expect(await sendAgain(id)).toBeNull();
  });

  it("an internal note", async () => {
    const id = await newTicket();
    expect(await addMessage(acme, aisha, id, { kind: "note", body: "Known bug" })).toEqual({ ok: true });
    expect(await acme.select().from(outgoingEmail)).toEqual([]);
  });

  it("a reply that was refused", async () => {
    const id = await newTicket();
    expect(await addMessage(acme, aisha, id, { kind: "reply", body: " ", status: "pending" })).toMatchObject({ ok: false });
    expect(await acme.select().from(outgoingEmail)).toEqual([]);
  });

  it("nothing is left behind when the ticket is erased", async () => {
    const id = await newTicket();
    await reply(id);
    await acme.delete(ticket).where(eq(ticket.id, id));
    expect(await acme.select().from(outgoingEmail)).toEqual([]);
  });
});
