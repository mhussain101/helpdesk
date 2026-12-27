// Unfinished sign-ups (#216, baseline §1m): everything before the email is verified. Better Auth has no part in it. A
// sign-up stands alone: nothing here, nor in ./sign-up or ./change-email, looks an email up, so two with one email are two
// sign-ups, and there is nothing to tell who already has a login. One is finished by ./verification or deleted by
// ./daily-cleanup.
import { createHash, randomBytes } from "node:crypto";
import { hashPassword, verifyPassword } from "better-auth/crypto";
import { and, eq, gt } from "drizzle-orm";
import type { Db, MainDb } from "@/db/client";
import { workspaceList } from "@/db/main-schema";
import { signingUpBrowser, unfinishedSignUp } from "@/db/schema";
import { deployment } from "@/features/tenancy/site";
import type { Mail, Mailer } from "@/lib/mailer";

export type UnfinishedSignUp = typeof unfinishedSignUp.$inferSelect;

const DAY_MS = 24 * 60 * 60 * 1000;
export const VERIFICATION_LINK_MS = DAY_MS;
/** How long a browser keeps its holding page: as long as the link it waits for works. */
export const SIGNING_UP_BROWSER_MS = DAY_MS;

export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

/** Makes the sign-up whose subdomain is held under this ID. No link works until its first email goes. */
export async function makeSignUp(
  db: Db,
  { password, ...signUp }: { id: string; email: string; password: string; workspaceName: string; timezone: string; firstSubmittedAt: Date },
): Promise<void> {
  await db.insert(unfinishedSignUp).values({ ...signUp, passwordHash: await hashPassword(password) });
}

export async function findSignUp(db: Db, id: string): Promise<UnfinishedSignUp | null> {
  const [found] = await db.select().from(unfinishedSignUp).where(eq(unfinishedSignUp.id, id));
  return found ?? null;
}

// The browsers that wait on it.

/** Remembers a browser that signed up, or signed in to its sign-up. Returns the secret for its cookie. */
export async function rememberBrowser(db: Db, signUpId: string): Promise<string> {
  const secret = randomBytes(32).toString("base64url");
  await db.insert(signingUpBrowser).values({ secretHash: hashToken(secret), signUpId, expiresAt: new Date(Date.now() + SIGNING_UP_BROWSER_MS) });
  return secret;
}

export async function forgetBrowser(db: Db, secret: string): Promise<void> {
  await db.delete(signingUpBrowser).where(eq(signingUpBrowser.secretHash, hashToken(secret)));
}

/** The unfinished sign-up this browser waits on, or null: none, too long ago, or finished or deleted since. */
export async function signUpOfBrowser(db: Db, secret: string | undefined): Promise<UnfinishedSignUp | null> {
  if (!secret) return null;
  const [found] = await db
    .select({ signUp: unfinishedSignUp })
    .from(signingUpBrowser)
    .innerJoin(unfinishedSignUp, eq(unfinishedSignUp.id, signingUpBrowser.signUpId))
    .where(and(eq(signingUpBrowser.secretHash, hashToken(secret)), gt(signingUpBrowser.expiresAt, new Date())));
  return found?.signUp ?? null;
}

/**
 * The unfinished sign-up that holds this subdomain, if the email and password are its own; else null. Always one password's
 * work, so the time taken doesn't tell a wrong email from a wrong password (#104).
 */
export async function signUpFor(
  { db, main }: { db: Db; main: MainDb },
  subdomain: string,
  { email, password }: { email: string; password: string },
): Promise<UnfinishedSignUp | null> {
  const [held] = await main.select({ id: workspaceList.id }).from(workspaceList).where(eq(workspaceList.slug, subdomain));
  const signUp = held && (await findSignUp(db, held.id));
  if (signUp?.email !== email) {
    await hashPassword(password);
    return null;
  }
  return (await verifyPassword({ hash: signUp.passwordHash, password })) ? signUp : null;
}

// Its link.

/** The ID of the sign-up a link's token names. Only a look-up: whether the link works is linkWorks'. */
export const signUpIdIn = (token: string) => token.split(".")[0];

/** Whether this token is of the sign-up's newest link (#5), sent to its present address (#42), in its 24 hours. */
export const linkWorks = (signUp: UnfinishedSignUp, token: string) =>
  signUp.linkHash === hashToken(token) && signUp.linkExpiresAt !== null && signUp.linkExpiresAt > new Date();

/** Emails the sign-up a new link, which becomes the only one that works. Its caller has claimed the send (./verification-email). */
export async function sendVerificationEmail({ db, mailer }: { db: Db; mailer: Mailer }, { id, email }: Pick<UnfinishedSignUp, "id" | "email">): Promise<void> {
  const token = `${id}.${randomBytes(32).toString("base64url")}`;
  const linkExpiresAt = new Date(Date.now() + VERIFICATION_LINK_MS);
  try {
    await mailer.send(verificationEmail(email, `${deployment().rootUrl}/verify-email?token=${encodeURIComponent(token)}`));
  } catch (error) {
    // The sign-up stands, and so does its last link: "Send the email again" is on the holding page.
    console.error("Verification email not sent for sign-up:", id, String(error));
    return;
  }
  // Not if its address changed meanwhile: this link went to the old one.
  await db
    .update(unfinishedSignUp)
    .set({ linkHash: hashToken(token), linkExpiresAt })
    .where(and(eq(unfinishedSignUp.id, id), eq(unfinishedSignUp.email, email)));
}

const verificationEmail = (to: string, link: string): Mail => ({
  to,
  subject: "Confirm your email address",
  text: `Confirm your email address to open your helpdesk:\n\n${link}\n\nThe link works for 24 hours.`,
  html: `<p>Confirm your email address to open your helpdesk:</p><p><a href="${link}">Confirm your email address</a></p><p>The link works for 24 hours.</p>`,
});
