// A verification email that bounced (#274): its address doesn't exist, or its mail server refused it. The holding page then
// says so, only to the browsers that wait on that sign-up (./current-user), and it says nothing about who has an account:
// a bounce is about the address alone.
import { and, eq, isNotNull } from "drizzle-orm";
import type { RegionDb, RegionDbs } from "@/db/client";
import { emailsSentToAddress, unfinishedSignUp } from "@/db/schema";
import type { UndeliveredEmail } from "@/lib/mailer";
import { REGIONS } from "@/lib/regions";

/** Longer than handing one email over can take. Its send is claimed first, and its ID saved after. */
const SENDING_MS = 30_000;

/**
 * Records that an email bounced on the sign-up whose newest one it was. False, with nothing changed, when there is none: it
 * was another email, or a newer one has gone since, or the address was changed. Throws when that can't be told yet, as an email to
 * the address may be being sent, whose ID isn't saved: the mail service then tells us again.
 */
export async function recordSignUpBounce(regionDbs: RegionDbs, { serviceId, failed }: Pick<UndeliveredEmail, "serviceId" | "failed">): Promise<boolean> {
  // The news doesn't name a data region, and every region's sign-up emails come from one address.
  const dbs = await Promise.all(REGIONS.map(({ code }) => regionDbs(code)));
  for (const db of dbs) {
    const found = await db
      .update(unfinishedSignUp)
      .set({ emailBouncedAt: new Date() })
      .where(eq(unfinishedSignUp.emailServiceId, serviceId))
      .returning({ id: unfinishedSignUp.id });
    if (found.length > 0) return true;
  }
  for (const db of dbs) {
    if (await maybeSending(db, failed)) throw new Error("News of a bounce came while a sign-up email to that address may have been being sent.");
  }
  return false;
}

async function maybeSending(db: RegionDb, addresses: string[]): Promise<boolean> {
  for (const address of addresses) {
    const [row] = await db.select({ sentAt: emailsSentToAddress.sentAt }).from(emailsSentToAddress).where(eq(emailsSentToAddress.email, address));
    if (row?.sentAt.some((at) => Date.now() - at.getTime() < SENDING_MS)) return true;
  }
  return false;
}

/** For the test page: what recordSignUpBounce does when the mail service says that the newest email of each unfinished sign-up with this address bounced. How many there were. */
export async function bounceSignUpEmails(regionDbs: RegionDbs, address: string): Promise<number> {
  const email = address.trim().toLowerCase();
  let bounced = 0;
  for (const { code } of REGIONS) {
    const waiting = await (await regionDbs(code))
      .select({ serviceId: unfinishedSignUp.emailServiceId })
      .from(unfinishedSignUp)
      .where(and(eq(unfinishedSignUp.email, email), isNotNull(unfinishedSignUp.emailServiceId)));
    for (const { serviceId } of waiting) if (await recordSignUpBounce(regionDbs, { serviceId: serviceId!, failed: [email] })) bounced++;
  }
  return bounced;
}
