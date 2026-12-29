// What the test page (src/app/test-email) says in the mail service's place (#313): the notices the webhook would read, for
// handleCall (./handle-call), which does all the work. These only look up what goes in one, and change nothing.
import { randomInt, randomUUID } from "node:crypto";
import { and, desc, eq, isNotNull } from "drizzle-orm";
import type { RegionDbs } from "@/db/client";
import { message, outgoingEmail, ticket } from "@/db/workspace-schema";
import { newestSignUpEmails } from "@/features/auth/bounced-email";
import { builtInAddress } from "@/features/customer-email/built-in-address";
import { lastSentReply } from "@/features/customer-email/customer-email";
import { workspaceWithAddress, type FindingDeps } from "@/features/customer-email/sender";
import { googleConfirmationEmail } from "@/features/settings/google-confirmation";
import { latestForwardingTest } from "@/features/settings/support-addresses";
import type { WebhookCall } from "@/lib/mail-service";

type Notice<S extends WebhookCall["state"]> = Extract<WebhookCall, { state: S }>;

/** Who ChatNow's own emails come from. */
const CHATNOW = { name: "ChatNow", address: "accounts@chatnow.help" };

/** The last reply on ticket #number, in the workspace with this address, was delivered to everyone it was sent to (#250). Null when there is none. */
export async function deliveredReply(deps: FindingDeps, address: string, number: number): Promise<Notice<"delivered"> | null> {
  const last = await lastSentReply(deps, address, number);
  return last && { state: "delivered", email: { serviceId: last.serviceId, from: last.from, delivered: [last.to, ...last.cc] } };
}

/** That reply couldn't be delivered (#151) to this address, or else to the customer's. Null when there is none, or it wasn't sent to that address (#192). */
export async function bouncedReply(deps: FindingDeps, address: string, number: number, failed?: string): Promise<Notice<"undelivered"> | null> {
  const last = await lastSentReply(deps, address, number);
  if (!last || (failed && ![last.to, ...last.cc].includes(failed))) return null;
  return { state: "undelivered", email: { serviceId: last.serviceId, from: last.from, failed: [failed || last.to] } };
}

/** The newest email of each unfinished sign-up with this address couldn't be delivered (#274). */
export async function bouncedSignUps(regionDbs: RegionDbs, address: string): Promise<Notice<"undelivered">[]> {
  const email = address.trim().toLowerCase();
  const serviceIds = await newestSignUpEmails(regionDbs, email);
  return serviceIds.map((serviceId) => ({ state: "undelivered", email: { serviceId, from: CHATNOW.address, failed: [email] } }));
}

/**
 * The latest forwarding test sent to this support address came in at the workspace with this built-in address, forwarded (#203).
 * Null when there is no such workspace, or no test was sent there. workspace: its name.
 */
export async function forwardedTest(deps: FindingDeps, address: string, supportAddress: string): Promise<{ workspace: string; call: Notice<"received"> } | null> {
  const found = await workspaceWithAddress(deps, address);
  const test = found && (await latestForwardingTest(found.db, supportAddress));
  if (!test) return null;
  const email = { ...plainEmail(), ...test, to: [builtInAddress(found.workspace)], toList: [{ name: null, address: supportAddress }], from: CHATNOW };
  return { workspace: found.workspace.name, call: { state: "received", email } };
}

/** Google's email to confirm forwarding from this support address came in there (#204), with this code. Null when there is no such workspace. */
export async function googleSendsCode(deps: FindingDeps, address: string, supportAddress: string): Promise<{ workspace: string; code: string; call: Notice<"received"> } | null> {
  const found = await workspaceWithAddress(deps, address);
  if (!found) return null;
  const builtIn = builtInAddress(found.workspace);
  const code = String(randomInt(100_000_000, 1_000_000_000));
  const email = { ...plainEmail(), ...googleConfirmationEmail(supportAddress, builtIn, code), to: [builtIn], toList: [{ name: null, address: builtIn }] };
  return { workspace: found.workspace.name, code, call: { state: "received", email } };
}

/** What the emails made here have in common. */
const plainEmail = () => ({ messageId: `<${randomUUID()}@example.com>`, ccList: [], files: [], answers: [], automatic: null, verdict: null });

/**
 * What an email that answers ticket #number names (#149): the Message-ID of the last email on ticket #number, sent or received, in the workspaces these
 * addresses belong to. None when there is no such ticket, or no email on it.
 */
export async function lastEmailOf(deps: FindingDeps, to: string[], number: number): Promise<string[]> {
  const last: string[] = [];
  for (const address of new Set(to)) {
    const found = await workspaceWithAddress(deps, address);
    if (!found) continue;
    const { db } = found;
    const [received] = await db
      .select({ id: message.mailMessageId, at: message.createdAt })
      .from(message)
      .innerJoin(ticket, eq(message.ticketId, ticket.id))
      .where(and(eq(ticket.number, number), isNotNull(message.mailMessageId)))
      .orderBy(desc(message.createdAt))
      .limit(1);
    const [sent] = await db
      .select({ id: outgoingEmail.mailMessageId, at: outgoingEmail.createdAt })
      .from(outgoingEmail)
      .innerJoin(ticket, eq(outgoingEmail.ticketId, ticket.id))
      .where(and(eq(ticket.number, number), eq(outgoingEmail.state, "sent")))
      .orderBy(desc(outgoingEmail.createdAt))
      .limit(1);
    const email = sent && (!received || sent.at >= received.at) ? sent : received;
    if (email?.id) last.push(email.id);
  }
  return last;
}
