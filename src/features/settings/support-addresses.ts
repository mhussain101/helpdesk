// Support addresses (#203, EML-01, baseline §1k, §1l; "Support address" in CONTEXT.md): the business's own addresses that
// forward to the built-in one, and the test email that shows whether one does. As in email-settings.ts, each function that
// takes the signed-in staff member answers null to anyone who may not change settings.
//
// Anyone can type any address, so one counts as a helpdesk's own only once its test has passed (owner, 28 Dec 2026): then no
// other helpdesk, in any data region, can add or test it. Which helpdesk that is, is in the region database.
import { randomBytes } from "node:crypto";
import { and, asc, count, desc, eq, gt, gte, isNull, lte, ne, sql } from "drizzle-orm";
import type { MainDb, RegionDbs } from "@/db/client";
import { provenSupportAddress } from "@/db/schema";
import { forwardingTest, supportAddress, workspaceIdentity } from "@/db/workspace-schema";
import type { WorkspaceDb } from "@/db/workspaces";
import { isId } from "@/features/customers/customers";
import { countEmails } from "@/features/email-counts/email-counts";
import { countStaffEmail } from "@/features/email-counts/staff-emails";
import { isBuiltInAddress } from "@/features/receiving/own-addresses";
import { emailInput, emailOf } from "@/features/tickets/tickets";
import { subdomainOfAddress } from "@/features/customer-email/built-in-address";
import { possibleReplyAddresses, replyAddressOf, settleReplyAddress } from "@/features/customer-email/reply-address";
import { escapeHtml } from "@/lib/email-body";
import { handOver } from "@/lib/hand-over";
import { may } from "@/features/workspaces/permissions";
import type { StaffInWorkspace } from "@/features/workspaces/workspaces";
import type { IncomingEmail, Mail, Mailer } from "@/lib/mailer";
import { REGIONS } from "@/lib/regions";
import { scramble } from "@/lib/secret";
import { startOfDay } from "@/lib/start-of-day";
import { googleConfirmation } from "./google-confirmation";
import { SUPPORT_ADDRESSES_MAX } from "./support-address-limit";
import type { Asking as AskingHere } from "./workspace-settings";

/** Who is asking, and in which workspace: what these functions need of a StaffInWorkspace. */
type Asking = AskingHere & { workspace: Pick<StaffInWorkspace["workspace"], "id" | "slug" | "region"> };
/** The databases that workspaces share: whose an address is, is asked across them all. */
type Shared = { main: MainDb; regionDbs: RegionDbs };

const NOT_AN_ADDRESS = "Enter a valid email address";
const ALREADY_ADDED = "You've already added that address";
const BUILT_IN = "That's your helpdesk's own address";
const ANOTHERS = "Another helpdesk already uses that address";
const FULL = `You can add at most ${SUPPORT_ADDRESSES_MAX} support addresses. Remove one first.`;

/** The longest an email address can be (RFC 5321). */
const ADDRESS_MAX = 254;
/** How long the page watches for a test. One that arrives later still passes. */
const WATCHED_FOR_MS = 2 * 60 * 1000;
/** How many tests a workspace sends in a day, whichever addresses they are to, so that nobody floods a stranger's mailbox with them (owner, 28 Dec 2026). */
const TESTS_A_DAY = 20;
const TOO_MANY_TESTS = `You've sent ${TESTS_A_DAY} test emails today. You can send more tomorrow.`;
const NOT_SENT = "We couldn't send the test email. Try again in a moment.";
const TESTS_KEPT_MS = 30 * 24 * 60 * 60 * 1000;

/** untested: no test was ever sent. waiting: one is being watched for. works: the latest one arrived. failed: it didn't, so far. */
export type ForwardingStatus = "untested" | "waiting" | "works" | "failed";
/**
 * testedAt: when a test last arrived, even if a later one hasn't. reply: whether it is the reply address (#206), or can be; null when it can't.
 * google: what Google sent to confirm forwarding from it (#204), until a test passes.
 */
export type SupportAddress = { id: string; address: string; status: ForwardingStatus; testedAt: Date | null; reply: "in_use" | "can_be" | null; google: { code: string; link: string } | null };

export type Changed = { ok: true } | { ok: false; error: string };
const refused = (error: string): Changed => ({ ok: false, error });

function statusOf({ testSentAt, testedAt }: Pick<typeof supportAddress.$inferSelect, "testSentAt" | "testedAt">, now: Date): ForwardingStatus {
  if (testedAt && (!testSentAt || testedAt >= testSentAt)) return "works";
  if (!testSentAt) return "untested";
  return now.getTime() - testSentAt.getTime() < WATCHED_FOR_MS ? "waiting" : "failed";
}

/** The workspace's support addresses, in the order they were added. */
export async function supportAddresses({ staff, db }: AskingHere, now = new Date()): Promise<SupportAddress[] | null> {
  if (!may(staff, "settings")) return null;
  const [rows, replyAddress, possible] = await Promise.all([db.select().from(supportAddress).orderBy(asc(supportAddress.seq)), replyAddressOf(db), possibleReplyAddresses(db)]);
  return rows.map((row) => ({
    id: row.id,
    address: row.address,
    status: statusOf(row, now),
    testedAt: row.testedAt,
    reply: row.address === replyAddress ? "in_use" : possible.includes(row.address) ? "can_be" : null,
    google: row.googleCode && row.googleLink ? { code: row.googleCode, link: row.googleLink } : null,
  }));
}

/** Whether a test has passed for this address at another workspace, in any data region. */
async function isAnothers(regionDbs: RegionDbs, address: string, workspaceId: string): Promise<boolean> {
  const others = await Promise.all(
    REGIONS.map(async ({ code }) =>
      (await regionDbs(code)).$count(provenSupportAddress, and(eq(provenSupportAddress.address, address), ne(provenSupportAddress.workspaceId, workspaceId))),
    ),
  );
  return others.some((found) => found > 0);
}

/** Makes the address this workspace's, unless it is another's. Two workspaces at once, in any regions, take turns on a lock in the one database they share, which keeps no trace of it. */
async function claim({ main, regionDbs }: Shared, address: string, workspace: Asking["workspace"]): Promise<boolean> {
  return main.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${`support-address:${address}`}, 0))`);
    if (await isAnothers(regionDbs, address, workspace.id)) return false;
    await (await regionDbs(workspace.region)).insert(provenSupportAddress).values({ address, workspaceId: workspace.id }).onConflictDoNothing();
    return true;
  });
}

/** Lets go of an address that was this workspace's. */
async function release(regionDbs: RegionDbs, address: string, workspace: Asking["workspace"]): Promise<void> {
  await (await regionDbs(workspace.region))
    .delete(provenSupportAddress)
    .where(and(eq(provenSupportAddress.address, address), eq(provenSupportAddress.workspaceId, workspace.id)));
}

/** Changes to a workspace's support addresses, and its tests, take turns on its one identity row, so none passes a limit together. */
const takeTurns = (tx: Pick<WorkspaceDb, "select">) => tx.select().from(workspaceIdentity).for("update");

export async function addSupportAddress({ main, regionDbs }: Shared, { staff, workspace, db }: Asking, raw: string, now = new Date()): Promise<Changed | null> {
  if (!may(staff, "settings")) return null;
  const address = emailOf(raw);
  if (address.length > ADDRESS_MAX || !emailInput.safeParse(address).success) return refused(NOT_AN_ADDRESS);
  if (await isBuiltInAddress(main, workspace, address, now)) return refused(BUILT_IN);
  // Any other address at our own mail domains is another helpdesk's, or the next one's to sign up.
  const anothers = subdomainOfAddress(address) !== null || (await isAnothers(regionDbs, address, workspace.id));
  return db.transaction(async (tx) => {
    await takeTurns(tx);
    const added = await tx.select({ address: supportAddress.address }).from(supportAddress);
    if (added.some((one) => one.address === address)) return refused(ALREADY_ADDED);
    if (added.length >= SUPPORT_ADDRESSES_MAX) return refused(FULL);
    if (anothers) return refused(ANOTHERS);
    // Taken off and added again while its test is being watched for: it still is, so that nothing more is sent to it meanwhile.
    const [watched] = await tx
      .select({ testSentAt: forwardingTest.sentAt })
      .from(forwardingTest)
      .where(and(eq(forwardingTest.address, address), isNull(forwardingTest.arrivedAt), gt(forwardingTest.sentAt, new Date(now.getTime() - WATCHED_FOR_MS))))
      .orderBy(desc(forwardingTest.sentAt))
      .limit(1);
    await tx.insert(supportAddress).values({ address, ...watched });
    return { ok: true };
  });
}

/** "Use for replies" (#206): emails to customers come from this address from now on. One that can't be the reply address (any more) changes nothing. */
export async function chooseReplyAddress({ staff, db }: Pick<Asking, "staff" | "db">, id: string): Promise<Changed | null> {
  if (!may(staff, "settings")) return null;
  if (!isId(id)) return { ok: true };
  await db.transaction(async (tx) => {
    const [chosen] = await tx.select({ address: supportAddress.address }).from(supportAddress).where(eq(supportAddress.id, id));
    if (chosen) await settleReplyAddress(tx, chosen.address);
  });
  return { ok: true };
}

/** Takes an address off, and lets another helpdesk have it. If it was the reply address, the oldest other one takes over (#206). One that isn't there (any more) changes nothing. */
export async function removeSupportAddress({ regionDbs }: Pick<Shared, "regionDbs">, { staff, workspace, db }: Asking, id: string): Promise<true | null> {
  if (!may(staff, "settings")) return null;
  if (!isId(id)) return true;
  const [found] = await db.select({ address: supportAddress.address }).from(supportAddress).where(eq(supportAddress.id, id));
  if (!found) return true;
  // Let go of on both sides of taking it off: first, so that pressing Remove again finishes one that failed half way; and
  // after, for a test that passed in between.
  await release(regionDbs, found.address, workspace);
  await db.transaction(async (tx) => {
    await tx.delete(supportAddress).where(eq(supportAddress.id, id));
    await settleReplyAddress(tx);
  });
  await release(regionDbs, found.address, workspace);
  return true;
}

const HALF_CODE = 16;
/** A test's code: its ID, then as much again that only the app can make from it. So nobody can make one up, and only an email that has one is looked up. */
const codeOf = (id: string) => `${id}${scramble("forwarding-test", id).slice(0, HALF_CODE)}`;

/** The IDs of the forwarding tests, any workspace's, whose codes are in the email. A forward may change its sender, subject and headers, so only its words are looked at. */
function testsIn({ subject, text, html }: Pick<IncomingEmail, "subject" | "text" | "html">): string[] {
  const codes = new Set([subject, text, html].flatMap((part) => part.match(/\b[0-9a-f]{32}\b/g) ?? []));
  return [...codes].map((code) => code.slice(0, HALF_CODE)).filter((id) => codes.has(codeOf(id)));
}

/**
 * Emails the address a test, and starts watching for it (receiveForwardingTest). While one is being watched, nothing more is
 * sent. An address that was taken off meanwhile changes nothing.
 */
export async function sendForwardingTest(
  { regionDbs, mailer, pause }: Pick<Shared, "regionDbs"> & { mailer: Mailer; pause?: (ms: number) => Promise<void> },
  { staff, workspace, db }: Asking,
  id: string,
  now = new Date(),
): Promise<Changed | null> {
  if (!may(staff, "settings")) return null;
  if (!isId(id)) return { ok: true };
  const [asked] = await db.select({ address: supportAddress.address }).from(supportAddress).where(eq(supportAddress.id, id));
  if (!asked) return { ok: true };
  if (await isAnothers(regionDbs, asked.address, workspace.id)) return refused(ANOTHERS);

  const testId = randomBytes(HALF_CODE / 2).toString("hex");
  const started = await db.transaction(async (tx) => {
    await takeTurns(tx);
    const [current] = await tx.select().from(supportAddress).where(eq(supportAddress.id, id));
    if (!current || statusOf(current, now) === "waiting") return null;
    const [{ today }] = await tx.select({ today: count() }).from(forwardingTest).where(gte(forwardingTest.sentAt, startOfDay(now)));
    if (today >= TESTS_A_DAY) return refused(TOO_MANY_TESTS);
    await tx.insert(forwardingTest).values({ id: testId, address: current.address, sentAt: now });
    await tx.update(supportAddress).set({ testSentAt: now }).where(eq(supportAddress.id, id));
    return { before: current.testSentAt };
  });
  if (!started) return { ok: true };
  if ("ok" in started) return started;
  try {
    const taken = await handOver({ mailer, pause }, { to: asked.address, region: workspace.region, idempotencyKey: `forwarding-test/${testId}`, ...testEmail(asked.address, codeOf(testId)) });
    await countStaffEmail({ db, regionDbs, workspace }, "forwarding_test", taken.id);
    return { ok: true };
  } catch (error) {
    // The test itself stays: it may have gone after all, and it counts towards the day's.
    console.error("Forwarding test not sent. Workspace:", workspace.id, String(error));
    await db.update(supportAddress).set({ testSentAt: started.before }).where(and(eq(supportAddress.id, id), eq(supportAddress.testSentAt, now)));
    return refused(NOT_SENT);
  }
}

/** The owner's wording (28 Dec 2026). It names no business: a stranger may get it, and anyone can name a workspace anything. */
function testEmail(address: string, code: string): Pick<Mail, "subject" | "text" | "html"> {
  const lines = [
    `This is a test email from ChatNow to check that ${address} forwards to your helpdesk. You don't need to do anything.`,
    `Test code: ${code}`,
  ];
  return { subject: "ChatNow forwarding test", text: lines.join("\n\n"), html: lines.map((line) => `<p>${escapeHtml(line)}</p>`).join("") };
}

/**
 * Whether an email that came in to this workspace is a forwarding test that it sent: then it is nothing else, not a ticket and
 * not held. Its address passes, however late it is; only the first copy of it counts. Another workspace's test is an ordinary
 * email here, as it may be a customer who asks about one (owner, 29 Dec 2026).
 */
export async function receiveForwardingTest(
  shared: Shared,
  { workspace, db }: Pick<Asking, "workspace" | "db">,
  email: Pick<IncomingEmail, "subject" | "text" | "html">,
  now = new Date(),
): Promise<boolean> {
  let isOurs = false;
  let isFirstCopy = false;
  for (const id of testsIn(email)) {
    const [test] = await db
      .select({ address: forwardingTest.address, arrivedAt: forwardingTest.arrivedAt, listed: supportAddress.id })
      .from(forwardingTest)
      .leftJoin(supportAddress, eq(supportAddress.address, forwardingTest.address))
      .where(eq(forwardingTest.id, id));
    if (!test) continue;
    isOurs = true;
    if (test.arrivedAt || !test.listed || !(await claim(shared, test.address, workspace))) continue;
    const passed = await db.transaction(async (tx) => {
      const first = await tx.update(forwardingTest).set({ arrivedAt: now }).where(and(eq(forwardingTest.id, id), isNull(forwardingTest.arrivedAt))).returning({ id: forwardingTest.id });
      if (first.length > 0) isFirstCopy = true;
      const listed = await tx.update(supportAddress).set({ testedAt: now, googleCode: null, googleLink: null }).where(eq(supportAddress.address, test.address)).returning({ id: supportAddress.id });
      await settleReplyAddress(tx);
      return listed;
    });
    // Taken off meanwhile: nobody would ever let go of it.
    if (passed.length === 0) await release(shared.regionDbs, test.address, workspace);
  }
  if (isFirstCopy) await countEmails(db, "received", 1, now);
  return isOurs;
}

/**
 * Whether an email that came in is Google's, to confirm forwarding to this workspace (#204): then it is nothing else, not a
 * ticket and not held. Its code and link are kept with the support address it is for, in place of an earlier one's; for any
 * other address it is dropped.
 */
export async function receiveGoogleConfirmation(db: Pick<WorkspaceDb, "insert" | "update">, email: Pick<IncomingEmail, "from" | "subject" | "text" | "html">, now = new Date()): Promise<boolean> {
  const confirmation = googleConfirmation(email);
  if (!confirmation) return false;
  const { address, code, link } = confirmation;
  // Delivered again it changes nothing, and isn't counted again.
  const kept = await db
    .update(supportAddress)
    .set({ googleCode: code, googleLink: link })
    .where(and(eq(supportAddress.address, address), sql`(${supportAddress.googleCode}, ${supportAddress.googleLink}) is distinct from (${code}::text, ${link}::text)`))
    .returning({ id: supportAddress.id });
  if (kept.length > 0) await countEmails(db, "received", 1, now);
  return true;
}

/** For the test page: the words of the latest test sent to this address, as it would arrive; null when none was. */
export async function latestForwardingTest(db: WorkspaceDb, address: string): Promise<Pick<Mail, "subject" | "text" | "html"> | null> {
  const [latest] = await db.select({ id: forwardingTest.id }).from(forwardingTest).where(eq(forwardingTest.address, address)).orderBy(desc(forwardingTest.sentAt)).limit(1);
  return latest ? testEmail(address, codeOf(latest.id)) : null;
}

/** The daily job: forgets the tests sent 30 or more days ago. */
export async function forgetOldForwardingTests(db: WorkspaceDb, now = new Date()): Promise<void> {
  await db.delete(forwardingTest).where(lte(forwardingTest.sentAt, new Date(now.getTime() - TESTS_KEPT_MS)));
}
