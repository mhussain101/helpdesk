// "Change email address" on the holding page (#42, D79, D84). The person who signed up (signed in, or in the browser
// that signed up) may change the address of their unfinished sign-up up to 3 times, without their password. The new
// address gets a verification email, every earlier link stops working, and the workspace is kept. A change to an
// address that already has an account looks the same on screen, but only emails that address "You already have an
// account" and leaves the unfinished sign-up as it was (#6).
import { and, eq, lt, sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import { user, verificationEmail } from "@/db/schema";
import type { Auth } from "@/lib/auth";
import type { Mailer } from "@/lib/mailer";
import { isUniqueViolation } from "./address-availability";
import { resendExistingAccountEmail } from "./existing-account";
import { signUpInput } from "./sign-up";
import { NO_LINK_YET, claimEmailSend, resendVerificationEmail, type ResendResult } from "./verification-email";

export const EMAIL_CHANGES_ALLOWED = 3;
export const SAME_ADDRESS = "This is the address we already have. Change it, or go back and send the email again.";

/**
 * Whoever the holding page offers "Send the email again": a signed-in unverified person, or the browser that signed
 * up. existingAccount: that browser typed an email that already had an account (#6), and userId is that account.
 */
export type HoldingPagePerson = { userId: string; existingAccount: boolean };

type Deps = { auth: Auth; db: Db; mailer: Mailer };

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

/**
 * Whether the holding page shows "Change email address" (offered), the "changed 3 times" line instead (used-up), or
 * neither (null): not the holding page's person, already verified, or a browser that typed a known email, which
 * gets the button only once its kept sign-up form can be moved to a new address (#44).
 */
export async function changeEmailOffer(db: Db, person: HoldingPagePerson | null): Promise<ChangeEmailOffer> {
  if (!person || person.existingAccount) return null;
  const signUp = await unfinishedSignUp(db, person.userId);
  if (!signUp) return null;
  return signUp.emailChanges >= EMAIL_CHANGES_ALLOWED ? { state: "used-up" } : { state: "offered" };
}

export type ChangeEmailResult =
  | { ok: true; email: string }
  | { ok: false; fieldErrors: { email: string } }
  | { ok: false; reason: "not-offered" | "used-up" };

export async function changeEmail(deps: Deps, person: HoldingPagePerson, raw: { email: string }): Promise<ChangeEmailResult> {
  const offer = await changeEmailOffer(deps.db, person);
  if (!offer) return { ok: false, reason: "not-offered" };
  if (offer.state === "used-up") return { ok: false, reason: "used-up" };

  // The same check, and the same message, as the sign-up form.
  const parsed = signUpInput.shape.email.safeParse(raw.email);
  if (!parsed.success) return { ok: false, fieldErrors: { email: parsed.error.issues[0].message } };
  const email = parsed.data;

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
 * "Send the email again": to the address the holding page shows. A verification email to the person's own address;
 * "You already have an account" when the address has an account, whether typed at sign-up (#6) or changed to (#42).
 */
export async function resendFromHoldingPage(deps: Deps, person: HoldingPagePerson): Promise<ResendResult> {
  const [row] = await deps.db
    .select({ email: user.email, verified: user.emailVerified, shownEmail: verificationEmail.shownEmail })
    .from(user)
    .leftJoin(verificationEmail, eq(verificationEmail.userId, user.id))
    .where(eq(user.id, person.userId));
  if (!row) throw new Error("No such user");
  if (person.existingAccount) return resendExistingAccountEmail(deps, row.email);
  if (row.verified) return { status: "verified" };
  if (row.shownEmail) return resendExistingAccountEmail(deps, row.shownEmail);
  return resendVerificationEmail(deps, person.userId);
}
