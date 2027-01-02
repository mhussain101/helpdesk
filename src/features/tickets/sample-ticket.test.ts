// The sample ticket a new workspace starts with (#90).
import { sql } from "drizzle-orm";
import { describe, expect, it, vi } from "vitest";
import { ticket } from "@/db/workspace-schema";
import { getTicket } from "./open-ticket";
import { makeSampleTicket, sampleTicketAfterOnboarding } from "./sample-ticket";
import { sampleToReply } from "./sample-to-reply";
import { addMessage } from "./staff-changes";
import { acme, bolt, cleanAcmeEachTest } from "@/test/acme";
import { AISHA_BEN_AND_BOLT, create, rows } from "@/test/tickets";

cleanAcmeEachTest(AISHA_BEN_AND_BOLT);

describe("the sample ticket (#90)", () => {
  it("is #1 in a new workspace: from Sample customer, New, Normal and the owner's, with ChatNow as the author of its message and 'created' line", async () => {
    const made = await makeSampleTicket(acme, { ownerId: "u-aisha" });
    const open = await getTicket(acme, made!.id);
    expect(open).toMatchObject({
      number: 1,
      subject: "SAMPLE: Unable to sign in after a password reset",
      status: "new",
      priority: "normal",
      assigneeId: "u-aisha",
      createdBy: null,
      customer: { name: "Sample customer", email: "sample.customer@example.com" },
    });
    expect(open!.thread).toEqual([
      expect.objectContaining({
        kind: "message",
        type: "customer",
        addedBy: null,
        body: [
          "Hi, this is a sample message so you can try replying.",
          "I reset my password this morning, but the new one doesn't work: the sign-in page says my email or password is wrong. I've tried three times.",
          "Can you help me get back into my account?",
          "Thanks",
        ].join("\n\n"),
      }),
      expect.objectContaining({ kind: "created", actorId: null }),
    ]);
    expect(await rows(acme)).toEqual({ tickets: 1, customers: 1, messages: 1, events: 1 });
  });

  it("is made once: asked again, or twice at the same moment, there is still one, and the owner's first ticket is #2", async () => {
    const made = await Promise.all([makeSampleTicket(acme, { ownerId: "u-aisha" }), makeSampleTicket(acme, { ownerId: "u-aisha" })]);
    expect(made.filter(Boolean)).toHaveLength(1);
    expect(await makeSampleTicket(acme, { ownerId: "u-aisha" })).toBeNull();
    expect(await rows(acme)).toEqual({ tickets: 1, customers: 1, messages: 1, events: 1 });
    expect((await create(acme)).number).toBe(2);
  });

  it("isn't made again once it is gone: its number is kept, so the next ticket is still #2", async () => {
    const made = await makeSampleTicket(acme, { ownerId: "u-aisha" });
    await acme.delete(ticket).where(sql`${ticket.id} = ${made!.id}`);
    expect(await makeSampleTicket(acme, { ownerId: "u-aisha" })).toBeNull();
    expect((await create(acme)).number).toBe(2);
  });

  it("isn't made in a workspace that already has a ticket", async () => {
    await create(acme);
    expect(await makeSampleTicket(acme, { ownerId: "u-aisha" })).toBeNull();
    expect(await rows(acme)).toMatchObject({ tickets: 1 });
  });

  it("is each workspace's own", async () => {
    await makeSampleTicket(acme, { ownerId: "u-aisha" });
    expect(await makeSampleTicket(bolt, { ownerId: "u-bolt" })).not.toBeNull();
    expect(await rows(bolt)).toMatchObject({ tickets: 1 });
  });

  it("takes a reply like any ticket, which sets it Pending", async () => {
    const made = await makeSampleTicket(acme, { ownerId: "u-aisha" });
    expect(await addMessage(acme, { staffId: "u-aisha" }, made!.id, { kind: "reply", body: "Try the link again.", status: "pending" })).toEqual({ ok: true, email: { kind: "reply", refused: "sample" } });
    const open = await getTicket(acme, made!.id);
    expect(open!.status).toBe("pending");
    expect(open!.thread.at(-1)).toMatchObject({ kind: "changed", actorId: "u-aisha", field: "status", from: "new", to: "pending" });
  });
});

describe("the owner finishing onboarding (#90)", () => {
  it("gets the sample ticket to reply to: its customer, its message and when it came", async () => {
    const id = await sampleTicketAfterOnboarding(async () => acme, "u-aisha");
    const [made] = await acme.select().from(ticket);
    expect(id).toBe(made.id);
    expect(await sampleToReply(acme, made.id)).toEqual({
      id: made.id,
      customer: "Sample customer",
      message: expect.objectContaining({
        type: "customer",
        addedBy: null,
        body: expect.stringMatching(/^Hi, this is a sample message so you can try replying\.\n\nI reset my password/),
        at: made.createdAt,
      }),
    });
  });

  it("gets none when the workspace already has a ticket", async () => {
    await create(acme);
    expect(await sampleTicketAfterOnboarding(async () => acme, "u-aisha")).toBeNull();
  });

  it("gets none, and no error, when the sample ticket can't be made", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    const down = async () => {
      throw new Error("no database");
    };
    expect(await sampleTicketAfterOnboarding(down, "u-aisha")).toBeNull();
    expect(logged).toHaveBeenCalledOnce();
    logged.mockRestore();
  });

  it("has no ordinary ticket to reply to, nor another workspace's sample, nor something that isn't an ID", async () => {
    const { id } = await create(acme);
    const other = await makeSampleTicket(bolt, { ownerId: "u-bolt" });
    expect(await sampleToReply(acme, id)).toBeNull();
    expect(await sampleToReply(acme, other!.id)).toBeNull();
    expect(await sampleToReply(acme, "1")).toBeNull();
  });
});
