// For tests of customer email (src/features/customer-email): what sends it, with a mail service that is a list, and emails in a
// state that takes long to reach. The only place where a test writes outgoing_email rows.
import { heldMessage, message, outgoingEmail } from "@/db/workspace-schema";
import type { WorkspaceDb } from "@/db/workspaces";
import type { Sender } from "@/features/customer-email/customer-email";
import type { FileStore } from "@/lib/file-store";
import type { Mail } from "@/lib/mailer";
import { REGIONS } from "@/lib/regions";
import { testFileStore } from "./files";

type State = (typeof outgoingEmail.$inferSelect)["state"];

export type TestSender = Sender & {
  workspace: { id: string; slug: string; region: string };
  /** Every email handed to the mail service, whether or not it took it; and those it took. Empty one with its length. */
  tries: Mail[];
  mails: Mail[];
  /** The mail service refuses this many of the next tries: all of them for Infinity, none for 0. */
  failNext(tries: number): void;
  /** What sends another workspace's emails, through the same mail service. */
  sender(inWorkspace: Pick<Sender, "db" | "workspace">): Sender;
};

/**
 * What sends Acme's emails, or this workspace's. Its mail service's ID for the first email it takes is "service-1", for the second
 * "service-2", and so on, unless serviceId says otherwise. It waits for nothing between tries. refusal: what the mail service refuses
 * an email with, at each try, or null when it takes it.
 */
export function testSender(
  db: WorkspaceDb,
  {
    workspace = { id: "w-acme", slug: "acme", region: REGIONS[0].code },
    store = testFileStore(),
    serviceId = (count) => `service-${count}`,
    refusal = () => null,
  }: { workspace?: TestSender["workspace"]; store?: FileStore; serviceId?: (count: number) => string; refusal?: (mail: Mail) => Error | null } = {},
): TestSender {
  const [tries, mails]: Mail[][] = [[], []];
  let failures = 0;
  let taken = 0;
  const service = {
    store,
    pause: async () => {},
    domainRefused: async () => null,
    mailer: {
      async send(mail: Mail) {
        tries.push(mail);
        if (failures > 0) {
          failures -= 1;
          throw new Error("The mail service is down");
        }
        const refused = refusal(mail);
        if (refused) throw refused;
        mails.push(mail);
        return { id: serviceId(++taken) };
      },
    },
  };
  return { ...service, db, workspace, tries, mails, failNext: (count) => void (failures = count), sender: (inWorkspace) => ({ ...service, ...inWorkspace }) };
}

/** Puts the workspace's emails in this state. at: when their state changed, if that matters. */
export async function emailsAre(db: WorkspaceDb, state: State, { at, serviceId }: { at?: Date; serviceId?: string } = {}): Promise<void> {
  await db.update(outgoingEmail).set({ state, serviceId, updatedAt: at });
}

/**
 * Makes this many emails in this state, last tried then, as if they had been recorded and sent: replies on this ticket, or confirm
 * emails of the web form or of a customer's sign-up, each to an address of its own; for a held request each with held, so that the daily
 * job finds them.
 */
export async function emailsIn(db: WorkspaceDb, state: State, count: number, of: { repliesOn: string } | { kind: "confirm"; held?: boolean } | { kind: "login_confirm" | "login_reset" }, at = new Date(), serviceId?: string): Promise<void> {
  if (count === 0) return;
  const each = <T>(make: (n: number) => T) => Array.from({ length: count }, (_, n) => make(n));
  const about = { state, serviceId, attemptedAt: at, updatedAt: at };
  const name = () => `<${crypto.randomUUID()}@example.com>`;
  if ("repliesOn" in of) {
    const ticketId = of.repliesOn;
    const replies = await db.insert(message).values(each(() => ({ ticketId, kind: "reply" as const, body: "Hi" }))).returning({ id: message.id });
    await db.insert(outgoingEmail).values(replies.map(({ id }) => ({ ...about, kind: "reply" as const, ticketId, messageId: id, to: "tom@example.com", mailMessageId: name() })));
    return;
  }
  const addresses = each((n) => `a-${n}@example.com`);
  const heldIds = "held" in of && of.held ? await holdFrom(db, addresses, at) : [];
  await db.insert(outgoingEmail).values(addresses.map((to, n) => ({ ...about, kind: of.kind, heldMessageId: heldIds[n], to, mailMessageId: name() })));
}

/** A web form request held from each of these addresses, for 7 days. Their IDs. */
async function holdFrom(db: WorkspaceDb, addresses: string[], at: Date): Promise<string[]> {
  const expiresAt = new Date(at.getTime() + 7 * 24 * 60 * 60 * 1000);
  const requests = addresses.map((senderEmail) => ({ reason: "unconfirmed" as const, senderName: "A B", senderEmail, subject: "s", body: "b", tokenHash: crypto.randomUUID(), receivedAt: at, expiresAt }));
  return (await db.insert(heldMessage).values(requests).returning({ id: heldMessage.id })).map(({ id }) => id);
}
