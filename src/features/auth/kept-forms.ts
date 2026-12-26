// The kept sign-up forms (#44) of browsers that typed an email with an unfinished sign-up: what becomes of one when it
// turns into a sign-up of its own. #216 lets every sign-up stand alone, and then no form is kept.
import { and, asc, eq, getTableColumns } from "drizzle-orm";
import type { Db } from "@/db/client";
import { account, keptSignUpForm, pendingVerification, user, verificationEmail } from "@/db/schema";
import { NO_LINK_YET } from "./verification-email";

type KeptForm = typeof keptSignUpForm.$inferSelect;

/**
 * The unfinished sign-up a kept form would have made with this email: its workspace, password and changes so far,
 * started at its first submit. The form is then gone and its browser waits on that sign-up like any other. No link works
 * yet: the next email's is the first. shownEmail: the address its holding page shows, if not its own. Throws a unique
 * violation, with nothing changed, when the email has a sign-up already.
 */
export async function signUpFromForm(
  db: Db,
  form: KeptForm,
  { email, emailChanges, shownEmail = null }: { email: string; emailChanges: number; shownEmail?: string | null },
): Promise<void> {
  const userId = crypto.randomUUID();
  await db.insert(user).values({
    id: userId,
    email,
    name: email.split("@")[0],
    workspaceId: form.organizationId,
    createdAt: form.createdAt,
    updatedAt: new Date(),
  });
  await db.insert(account).values({
    id: crypto.randomUUID(),
    accountId: userId,
    providerId: "credential",
    userId,
    password: form.passwordHash,
  });
  await db.insert(verificationEmail).values({ userId, latestTokenHash: NO_LINK_YET, emailChanges, shownEmail });
  await db.update(pendingVerification).set({ userId, existingAccount: false }).where(eq(pendingVerification.id, form.pendingVerificationId));
  await db.delete(keptSignUpForm).where(eq(keptSignUpForm.pendingVerificationId, form.pendingVerificationId));
}

/**
 * Before a verified person leaves the shared database (#215): the browsers that typed the same email while they were
 * unfinished keep their holding page. The email has no unfinished sign-up any more, so the oldest form becomes it, and
 * the others wait on that one as they did on this person.
 */
export async function passOnKeptForms(tx: Db, person: { id: string; email: string }): Promise<void> {
  const waiting = and(eq(pendingVerification.userId, person.id), eq(pendingVerification.existingAccount, true));
  const [oldest] = await tx
    .select(getTableColumns(keptSignUpForm))
    .from(keptSignUpForm)
    .innerJoin(pendingVerification, eq(pendingVerification.id, keptSignUpForm.pendingVerificationId))
    .where(waiting)
    .orderBy(asc(keptSignUpForm.createdAt))
    .limit(1);
  if (!oldest) return;
  // Frees the unique email. This person is deleted in the same transaction.
  await tx.update(user).set({ email: `${person.id}@verified.invalid` }).where(eq(user.id, person.id));
  await signUpFromForm(tx, oldest, { email: person.email, emailChanges: oldest.emailChanges, shownEmail: oldest.shownEmail });
  const [next] = await tx.select({ id: user.id }).from(user).where(eq(user.email, person.email));
  await tx.update(pendingVerification).set({ userId: next.id }).where(waiting);
}
