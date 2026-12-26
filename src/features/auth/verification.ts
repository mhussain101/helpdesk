// Finishing email verification, and telling which browser signed up.
// The sign-up browser holds a random secret in a cookie; we keep only its hash. A link signs a browser
// in only when that browser's secret matches the user named in the (already verified) link.
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { and, eq, gt } from "drizzle-orm";
import type { Db } from "@/db/client";
import { account, keptSignUpForm, pendingVerification, user, verificationEmail, verifiedStaffEmail, workspaceList } from "@/db/schema";
import { account as staffAccount, user as staffLogin } from "@/db/workspace-schema";
import type { Tx, WorkspaceDb, WorkspaceDirectory } from "@/db/workspaces";
import { VERIFICATION_LINK_SECONDS, readVerificationToken } from "@/lib/auth";
import { startHandover } from "./handover";
import { passOnKeptForms } from "./kept-forms";
import { isNewestLink } from "./verification-email";

export const PENDING_COOKIE = "helpdesk_pending_verification";

const hash = (secret: string) => createHash("sha256").update(secret).digest("hex");

/**
 * Remember the signing-up browser. Returns the secret for its cookie. keptForm: it signed up with an email that
 * already had an unfinished sign-up (userId is that person), so it gets the holding page but no link ever signs it in, and its
 * form is kept for "Change email address" (#44): its held workspace and the password's hash.
 */
export async function startPendingVerification(
  db: Db,
  userId: string,
  { keptForm }: { keptForm?: { organizationId: string; passwordHash: string } } = {},
): Promise<string> {
  const secret = randomBytes(32).toString("base64url");
  const id = randomUUID();
  const now = new Date();
  await db.insert(pendingVerification).values({
    id,
    userId,
    secretHash: hash(secret),
    existingAccount: !!keptForm,
    expiresAt: new Date(now.getTime() + VERIFICATION_LINK_SECONDS * 1000),
  });
  if (keptForm) await db.insert(keptSignUpForm).values({ pendingVerificationId: id, ...keptForm, createdAt: now });
  return secret;
}

export type HoldingPageView =
  | { redirect: string }
  | { email: string; action: "sign-out" }
  | { email: string; action: "sign-in"; signInHref: string };

/**
 * What the "Check your email" page shows. Whoever is waiting for the email, signed in or in the browser that signed up,
 * gets "Sign out" (waitingEmail: the address it shows). Anyone else gets "Sign in to continue" with the email filled in
 * (D84), or the sign-in page if no email is known.
 */
export function holdingPageView(input: { waitingEmail: string | null; emailParam?: string }): HoldingPageView {
  if (input.waitingEmail) return { email: input.waitingEmail, action: "sign-out" };
  const email = input.emailParam?.trim();
  if (!email) return { redirect: "/sign-in" };
  return { email, action: "sign-in", signInHref: `/sign-in?email=${encodeURIComponent(email)}` };
}

/**
 * email: the address the holding page shows, which a change may have set to another account's address (#42).
 * keptFormId: the browser that typed a known email, whose form is kept (#44).
 */
export type PendingUser = { id: string; email: string; existingAccount: boolean; keptFormId?: string };

/**
 * Who this browser is waiting on: the unverified person who signed up here, or, when the email already had an
 * account, that account whether verified or not (so the holding page looks the same either way). Else null.
 */
export async function pendingUser(db: Db, secret: string | undefined): Promise<PendingUser | null> {
  if (!secret) return null;
  const [row] = await db
    .select({
      id: user.id,
      email: user.email,
      verified: user.emailVerified,
      existingAccount: pendingVerification.existingAccount,
      shownEmail: verificationEmail.shownEmail,
      keptFormId: keptSignUpForm.pendingVerificationId,
      keptFormShownEmail: keptSignUpForm.shownEmail,
    })
    .from(pendingVerification)
    .innerJoin(user, eq(user.id, pendingVerification.userId))
    .leftJoin(verificationEmail, eq(verificationEmail.userId, user.id))
    .leftJoin(keptSignUpForm, eq(keptSignUpForm.pendingVerificationId, pendingVerification.id))
    .where(and(eq(pendingVerification.secretHash, hash(secret)), gt(pendingVerification.expiresAt, new Date())));
  if (!row || (row.verified && !row.existingAccount)) return null;
  // A browser that typed a known email shows that email, or the address its kept form last changed to, whatever
  // that account's own sign-up has done since.
  if (row.existingAccount) {
    return { id: row.id, email: row.keptFormShownEmail ?? row.email, existingAccount: true, keptFormId: row.keptFormId ?? undefined };
  }
  return { id: row.id, email: row.shownEmail ?? row.email, existingAccount: false };
}

/**
 * hand-over: the browser that signed up; handover is the one-time token that signs it in at its workspace's
 * subdomain (./handover). verified: any other browser, which must sign in with the password. not-set-up: the workspace's
 * database couldn't be made just now; the sign-up is as it was, and the same link finishes it later (#215).
 */
export type VerifyResult =
  | { status: "invalid" }
  | { status: "not-set-up" }
  | { status: "verified"; email: string; subdomain: string }
  | { status: "hand-over"; email: string; subdomain: string; handover: string };

/** The link's sign-up went, or its link was replaced, since it was looked up. */
class NoLongerWaiting extends Error {}

/**
 * Finishes the sign-up the link names (#215, ADR-0010): makes the workspace's own database (#75), moves the person into
 * it as its owner, and leaves nothing of them in the shared database but the email, for "Forgot your subdomain?".
 * headers: the browser's request; its user agent binds the hand-over to it.
 */
export async function verifyLink(
  { db, workspaces, headers }: { db: Db; workspaces: WorkspaceDirectory; headers?: Headers },
  { token, secret }: { token: string; secret?: string },
): Promise<VerifyResult> {
  // Say why in the server log (never the token or the email address).
  const refuse = (why: string): VerifyResult => {
    console.warn("Verification link refused:", why);
    return { status: "invalid" };
  };
  const named = await readVerificationToken(token);
  if (!named) return refuse("not ours, or expired");
  const [person] = await db.select().from(user).where(and(eq(user.id, named.userId), eq(user.emailVerified, false)));
  if (!person?.workspaceId) return (await alreadyFinished({ db, workspaces }, named)) ?? refuse("no such sign-up");
  // Only the newest verification email's link works (#5), and only for the address it was sent to (#42).
  if (person.email !== named.email || !(await isNewestLink(db, token))) return refuse("a newer link was sent");

  const { workspaceId } = person;
  const [workspace] = await db.select({ slug: workspaceList.slug }).from(workspaceList).where(eq(workspaceList.id, workspaceId));
  // Only the sign-up's own browsers. One that typed this email again keeps its holding page and is never signed in.
  const pending = await db
    .select()
    .from(pendingVerification)
    .where(and(eq(pendingVerification.userId, person.id), eq(pendingVerification.existingAccount, false)));
  const now = new Date();
  const sameBrowser = !!secret && pending.some((p) => p.secretHash === hash(secret) && p.expiresAt > now);

  try {
    await workspaces.provision(workspaceId, (own, tx) => moveIntoWorkspace(own, tx, { ...named, workspaceId, token }));
  } catch (error) {
    if (error instanceof NoLongerWaiting) return refuse("the sign-up changed meanwhile");
    console.error("Workspace not set up at verification; the same link tries again:", workspaceId, String(error));
    return { status: "not-set-up" };
  }
  const found = { email: person.email, subdomain: workspace.slug };
  if (!sameBrowser) return { status: "verified", ...found };
  const handover = await startHandover(await workspaces.open(workspaceId), { userId: person.id, userAgent: headers?.get("user-agent") ?? null });
  return { status: "hand-over", ...found, handover };
}

/** The person, with their password, from the shared database (tx) into their workspace's own. Safe to run again after a failure. */
async function moveIntoWorkspace(own: WorkspaceDb, tx: Tx, link: { userId: string; email: string; workspaceId: string; token: string }) {
  const [person] = await tx.select().from(user).where(eq(user.id, link.userId)).for("update");
  if (!person || person.email !== link.email || !(await isNewestLink(tx, link.token))) throw new NoLongerWaiting();
  const accounts = await tx.select().from(account).where(eq(account.userId, person.id));
  const { id, name, email, createdAt } = person;
  await own.transaction(async (to) => {
    await to
      .insert(staffLogin)
      .values({ id, name, email, emailVerified: true, role: "owner", createdAt })
      .onConflictDoUpdate({ target: staffLogin.id, set: { name, email } });
    for (const { id, accountId, providerId, userId, password } of accounts) {
      await to
        .insert(staffAccount)
        .values({ id, accountId, providerId, userId, password })
        .onConflictDoUpdate({ target: staffAccount.id, set: { password } });
    }
  });
  await tx.insert(verifiedStaffEmail).values({ email, workspaceId: link.workspaceId }).onConflictDoNothing();
  await passOnKeptForms(tx, person);
  // Their password, sessions and waiting browsers go with them.
  await tx.delete(user).where(eq(user.id, id));
}

/** The link of a sign-up that is finished already, pressed again: on to its workspace's sign-in page. Null if it isn't one. */
async function alreadyFinished(
  { db, workspaces }: { db: Db; workspaces: WorkspaceDirectory },
  { userId, email }: { userId: string; email: string },
): Promise<VerifyResult | null> {
  const verifiedAt = await db
    .select({ id: workspaceList.id, slug: workspaceList.slug })
    .from(verifiedStaffEmail)
    .innerJoin(workspaceList, eq(workspaceList.id, verifiedStaffEmail.workspaceId))
    .where(eq(verifiedStaffEmail.email, email));
  for (const { id, slug } of verifiedAt) {
    const login = and(eq(staffLogin.id, userId), eq(staffLogin.email, email));
    if ((await (await workspaces.open(id)).$count(staffLogin, login)) > 0) return { status: "verified", email, subdomain: slug };
  }
  return null;
}
