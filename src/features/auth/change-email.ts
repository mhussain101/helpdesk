// "Change email address" on the holding page (#42, D79, D84). The person who signed up (signed in, or in the browser
// that signed up) may change the address of their unfinished sign-up up to 3 times, without their password. The new
// address gets a verification email, every earlier link stops working, and the workspace is kept. A change to an
// address that already has an account looks the same on screen, but only emails that address "You already have an
// account" and leaves the unfinished sign-up as it was (#6). A browser that signed up with a known email has a kept
// form instead of a sign-up (#44): the same changes, words and limits apply, and a change to a new address makes the
// sign-up from the kept form, as if that address had been typed in the first place.
// Both of the holding page's email-sending presses fall under the per-IP limit of 5 an hour (#45, D87).
import { and, eq, getTableColumns, lt, sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import { account, keptSignUpForm, member, pendingVerification, user, verificationEmail } from "@/db/schema";
import type { Auth } from "@/lib/auth";
import type { Mailer } from "@/lib/mailer";
import { isUniqueViolation } from "./address-availability";
import { resendExistingAccountEmail } from "./existing-account";
import { signUpInput } from "./sign-up";
import { countHoldingPagePress, isHoldingPageIpBlocked } from "./holding-page-ip-limit";
import { NO_LINK_YET, claimEmailSend, resendVerificationEmail, type ResendResult } from "./verification-email";

export const EMAIL_CHANGES_ALLOWED = 3;
export const SAME_ADDRESS = "This is the address we already have. Change it, or go back and send the email again.";

/**
 * Whoever the holding page offers "Send the email again": a signed-in unverified person, or the browser that signed
 * up. existingAccount: that browser typed an email that already had an account (#6), and userId is that account.
 * keptFormId: that browser's kept sign-up form (#44); none for a browser that signed up so before #44.
 */
export type HoldingPagePerson = { userId: string; existingAccount: boolean; keptFormId?: string };

/** ip: the client's IP address, for the per-IP limit (#45). Null if unknown: then the limit doesn't apply. */
type Deps = { auth: Auth; db: Db; mailer: Mailer; ip?: string | null };

const ipBlocked = (deps: Deps) => (deps.ip ? isHoldingPageIpBlocked(deps.db, deps.ip) : Promise.resolve(false));
const countPress = async (deps: Deps) => {
  if (deps.ip) await countHoldingPagePress(deps.db, deps.ip);
};

async function unfinishedSignUp(db: Db, userId: string) {
  const [row] = await db
    .select({
      email: user.email,
      verified: user.emailVerified,
      emailChanges: verificationEmail.emailChanges,
      shownEmail: verificationEmail.shownEmail,
    })
    .from(user)
    .leftJoin(verificationEmail, eq(verificationEmail.userId, user.id))
    .where(eq(user.id, userId));
  return row && !row.verified ? { ...row, emailChanges: row.emailChanges ?? 0 } : null;
}

/** The address the holding page shows for an unfinished sign-up: the one it last changed to. */
export async function holdingPageEmail(db: Db, userId: string): Promise<string> {
  const [row] = await db
    .select({ email: user.email, shownEmail: verificationEmail.shownEmail })
    .from(user)
    .leftJoin(verificationEmail, eq(verificationEmail.userId, user.id))
    .where(eq(user.id, userId));
  if (!row) throw new Error("No such user");
  return row.shownEmail ?? row.email;
}

export type ChangeEmailOffer = { state: "offered" } | { state: "used-up" } | null;

async function keptForm(db: Db, person: HoldingPagePerson) {
  if (!person.existingAccount || !person.keptFormId) return null;
  const [row] = await db
    .select({ knownEmail: user.email, ...getTableColumns(keptSignUpForm) })
    .from(keptSignUpForm)
    .innerJoin(pendingVerification, eq(pendingVerification.id, keptSignUpForm.pendingVerificationId))
    .innerJoin(user, eq(user.id, pendingVerification.userId))
    .where(eq(keptSignUpForm.pendingVerificationId, person.keptFormId));
  return row ?? null;
}

/**
 * Whether the holding page shows "Change email address" (offered), the "changed 3 times" line instead (used-up), or
 * neither (null): not the holding page's person, or already verified.
 */
export async function changeEmailOffer(db: Db, person: HoldingPagePerson | null): Promise<ChangeEmailOffer> {
  if (!person) return null;
  const signUp = person.existingAccount ? await keptForm(db, person) : await unfinishedSignUp(db, person.userId);
  if (!signUp) return null;
  return signUp.emailChanges >= EMAIL_CHANGES_ALLOWED ? { state: "used-up" } : { state: "offered" };
}

export type ChangeEmailResult =
  | { ok: true; email: string }
  | { ok: false; fieldErrors: { email: string } }
  | { ok: false; reason: "not-offered" | "used-up" | "too-many" };

export async function changeEmail(deps: Deps, person: HoldingPagePerson, raw: { email: string }): Promise<ChangeEmailResult> {
  const offer = await changeEmailOffer(deps.db, person);
  if (!offer) return { ok: false, reason: "not-offered" };
  if (offer.state === "used-up") return { ok: false, reason: "used-up" };

  // The same check, and the same message, as the sign-up form.
  const parsed = signUpInput.shape.email.safeParse(raw.email);
  if (!parsed.success) return { ok: false, fieldErrors: { email: parsed.error.issues[0].message } };
  const email = parsed.data;
  // Too many presses from this IP (#45): refused before anything changes. A refused change isn't counted.
  if (await ipBlocked(deps)) return { ok: false, reason: "too-many" };
  const result = person.existingAccount ? await changeKeptFormEmail(deps, person, email) : await changeOwnEmail(deps, person, email);
  if (result.ok) await countPress(deps);
  return result;
}

async function changeOwnEmail(deps: Deps, person: HoldingPagePerson, email: string): Promise<ChangeEmailResult> {
  const signUp = (await unfinishedSignUp(deps.db, person.userId))!;
  if (email === (signUp.shownEmail ?? signUp.email)) return { ok: false, fieldErrors: { email: SAME_ADDRESS } };

  const backToOwn = email === signUp.email;
  const [holder] = backToOwn ? [] : await deps.db.select({ id: user.id }).from(user).where(eq(user.email, email)).limit(1);

  // Count the change and end every earlier link in one statement, so two submits at once can't make a 4th change.
  const counted = await deps.db
    .insert(verificationEmail)
    .values({ userId: person.userId, latestTokenHash: NO_LINK_YET, emailChanges: 1, shownEmail: holder ? email : null })
    .onConflictDoUpdate({
      target: verificationEmail.userId,
      set: {
        latestTokenHash: NO_LINK_YET,
        emailChanges: sql`${verificationEmail.emailChanges} + 1`,
        shownEmail: holder ? email : null,
      },
      setWhere: lt(verificationEmail.emailChanges, EMAIL_CHANGES_ALLOWED),
    })
    .returning({ userId: verificationEmail.userId });
  if (counted.length === 0) return { ok: false, reason: "used-up" };

  if (!holder && !backToOwn) {
    try {
      // Not verified, so no one is told at the old address. The name was the old address's local part (sign-up).
      await deps.db
        .update(user)
        .set({ email, name: email.split("@")[0], updatedAt: new Date() })
        .where(and(eq(user.id, person.userId), eq(user.emailVerified, false)));
    } catch (error) {
      if (!isUniqueViolation(error)) throw error;
      // Someone signed up with this address a moment ago: it now has an account after all.
      await deps.db.update(verificationEmail).set({ shownEmail: email }).where(eq(verificationEmail.userId, person.userId));
      await resendExistingAccountEmail(deps, email);
      return { ok: true, email };
    }
  }

  // Under the new address's own wait and daily limit. Held back by either, it goes on "Send the email again".
  if (holder) await resendExistingAccountEmail(deps, email);
  else if ((await claimEmailSend(deps.db, email)).status === "sent") {
    await deps.auth.api.sendVerificationEmail({ body: { email } });
  }
  return { ok: true, email };
}

/**
 * The change for a browser that typed a known email (#44). To another address with an account: shown and emailed
 * "You already have an account", as in changeEmail. To a new address: the sign-up the kept form would have made, with
 * its workspace, password and changes so far, started at its first submit; the form is then gone and this browser
 * waits on that sign-up like any other. The known email's own account is never touched.
 */
async function changeKeptFormEmail(deps: Deps, person: HoldingPagePerson, email: string): Promise<ChangeEmailResult> {
  const form = (await keptForm(deps.db, person))!;
  if (email === (form.shownEmail ?? form.knownEmail)) return { ok: false, fieldErrors: { email: SAME_ADDRESS } };

  // Counted and shown in one statement, so two submits at once can't make a 4th change.
  const [counted] = await deps.db
    .update(keptSignUpForm)
    .set({ emailChanges: sql`${keptSignUpForm.emailChanges} + 1`, shownEmail: email })
    .where(and(eq(keptSignUpForm.pendingVerificationId, form.pendingVerificationId), lt(keptSignUpForm.emailChanges, EMAIL_CHANGES_ALLOWED)))
    .returning({ emailChanges: keptSignUpForm.emailChanges });
  if (!counted) return { ok: false, reason: "used-up" };

  const [holder] = await deps.db.select({ id: user.id }).from(user).where(eq(user.email, email)).limit(1);
  if (holder) {
    await resendExistingAccountEmail(deps, email);
    return { ok: true, email };
  }

  const userId = crypto.randomUUID();
  try {
    // The address's claim: the unique email picks one winner if someone signs up with it at the same moment.
    await deps.db.insert(user).values({ id: userId, email, name: email.split("@")[0], createdAt: form.createdAt, updatedAt: new Date() });
  } catch (error) {
    if (!isUniqueViolation(error)) throw error;
    // It has an account after all: the kept form already shows it.
    await resendExistingAccountEmail(deps, email);
    return { ok: true, email };
  }
  await deps.db.insert(account).values({
    id: crypto.randomUUID(),
    accountId: userId,
    providerId: "credential",
    userId,
    password: form.passwordHash,
  });
  await deps.db.insert(member).values({ id: crypto.randomUUID(), organizationId: form.organizationId, userId, role: "owner" });
  // No link yet: the one below is the first. The changes so far carry over.
  await deps.db.insert(verificationEmail).values({ userId, latestTokenHash: NO_LINK_YET, emailChanges: counted.emailChanges });
  await deps.db
    .update(pendingVerification)
    .set({ userId, existingAccount: false })
    .where(eq(pendingVerification.id, form.pendingVerificationId));
  await deps.db.delete(keptSignUpForm).where(eq(keptSignUpForm.pendingVerificationId, form.pendingVerificationId));

  if ((await claimEmailSend(deps.db, email)).status === "sent") {
    await deps.auth.api.sendVerificationEmail({ body: { email } });
  }
  return { ok: true, email };
}

/**
 * "Send the email again": to the address the holding page shows. A verification email to the person's own address;
 * "You already have an account" when the address has an account, whether typed at sign-up (#6) or changed to (#42).
 */
export async function resendFromHoldingPage(deps: Deps, person: HoldingPagePerson): Promise<HoldingPageResendResult> {
  // Too many presses from this IP (#45). Only a press that sends an email is counted.
  if (await ipBlocked(deps)) return { status: "too-many" };
  const result = await resendTo(deps, person);
  if (result.status === "sent") await countPress(deps);
  return result;
}

export type HoldingPageResendResult = ResendResult | { status: "too-many" };

async function resendTo(deps: Deps, person: HoldingPagePerson): Promise<ResendResult> {
  const [row] = await deps.db
    .select({ email: user.email, verified: user.emailVerified, shownEmail: verificationEmail.shownEmail })
    .from(user)
    .leftJoin(verificationEmail, eq(verificationEmail.userId, user.id))
    .where(eq(user.id, person.userId));
  if (!row) throw new Error("No such user");
  if (person.existingAccount) return resendExistingAccountEmail(deps, (await keptForm(deps.db, person))?.shownEmail ?? row.email);
  if (row.verified) return { status: "verified" };
  if (row.shownEmail) return resendExistingAccountEmail(deps, row.shownEmail);
  return resendVerificationEmail(deps, person.userId);
}
