// Unfinished sign-ups (#216, baseline §1m): everything before the email is verified. Better Auth has no part in it. A
// sign-up stands alone: nothing here, nor in ./sign-up or ./change-email, looks an email up, so two with one email are two
// sign-ups, and there is nothing to tell who already has a login. One is finished by ./verification or deleted by
// ./daily-cleanup.
// It is kept in the region database of the data region picked (#219), and nowhere else. So its link and its browsers'
// cookies name that region; one that names none, or one that isn't on the list, finds nothing.
import { createHash, randomBytes } from "node:crypto";
import { hashPassword, verifyPassword } from "better-auth/crypto";
import { and, eq, gt, isNull } from "drizzle-orm";
import type { MainDb, RegionDb, RegionDbs } from "@/db/client";
import { workspaceList } from "@/db/main-schema";
import { signingUpBrowser, unfinishedSignUp } from "@/db/schema";
import { deployment } from "@/features/tenancy/site";
import type { Mail, Mailer } from "@/lib/mailer";
import { isRegion } from "@/lib/regions";
import { supportEmail } from "./support-email";

export type UnfinishedSignUp = typeof unfinishedSignUp.$inferSelect;

const DAY_MS = 24 * 60 * 60 * 1000;
export const VERIFICATION_LINK_MS = DAY_MS;
/** How long a browser keeps its holding page: as long as the link it waits for works. */
export const SIGNING_UP_BROWSER_MS = DAY_MS;

export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

/** Makes the sign-up whose subdomain is held under this ID. No link works until its first email goes. */
export async function makeSignUp(
  db: RegionDb,
  { password, ...signUp }: { id: string; email: string; password: string; workspaceName: string; timezone: string; firstSubmittedAt: Date },
): Promise<void> {
  await db.insert(unfinishedSignUp).values({ ...signUp, passwordHash: await hashPassword(password) });
}

export async function findSignUp(db: RegionDb, id: string): Promise<UnfinishedSignUp | null> {
  const [found] = await db.select().from(unfinishedSignUp).where(eq(unfinishedSignUp.id, id));
  return found ?? null;
}

// The browsers that wait on it.

/** What a waiting browser's cookie says: "<region's code>.<secret>". Null when its region isn't on the list. */
function readCookie(cookie: string | undefined): { region: string; secret: string } | null {
  const [region, secret] = cookie?.split(".") ?? [];
  return region && secret && isRegion(region) ? { region, secret } : null;
}

/** Remembers a browser that signed up in this region, or signed in to its sign-up there. Returns its cookie's value. */
export async function rememberBrowser({ db, region }: { db: RegionDb; region: string }, signUpId: string): Promise<string> {
  const secret = randomBytes(32).toString("base64url");
  await db.insert(signingUpBrowser).values({ secretHash: hashToken(secret), signUpId, expiresAt: new Date(Date.now() + SIGNING_UP_BROWSER_MS) });
  return `${region}.${secret}`;
}

export async function forgetBrowser(regionDbs: RegionDbs, cookie: string): Promise<void> {
  const waiting = readCookie(cookie);
  if (waiting) await (await regionDbs(waiting.region)).delete(signingUpBrowser).where(eq(signingUpBrowser.secretHash, hashToken(waiting.secret)));
}

/** An unfinished sign-up with the data region it is in. */
export type SignUpInRegion = UnfinishedSignUp & { region: string };

/** The unfinished sign-up this browser waits on, or null: none, too long ago, or finished or deleted since. */
export async function signUpOfBrowser(regionDbs: RegionDbs, cookie: string | undefined): Promise<SignUpInRegion | null> {
  const waiting = readCookie(cookie);
  return waiting && signUpOfBrowserIn({ db: await regionDbs(waiting.region), region: waiting.region }, cookie);
}

/** The same, when it is in this data region; null when it is in another, whose database isn't asked. */
export async function signUpOfBrowserIn({ db, region }: { db: RegionDb; region: string }, cookie: string | undefined): Promise<SignUpInRegion | null> {
  const waiting = readCookie(cookie);
  if (waiting?.region !== region) return null;
  const [found] = await db
    .select({ signUp: unfinishedSignUp })
    .from(signingUpBrowser)
    .innerJoin(unfinishedSignUp, eq(unfinishedSignUp.id, signingUpBrowser.signUpId))
    .where(and(eq(signingUpBrowser.secretHash, hashToken(waiting.secret)), gt(signingUpBrowser.expiresAt, new Date())));
  return found ? { ...found.signUp, region } : null;
}

/** The ID and data region of the unfinished sign-up that holds this subdomain, from the main database. */
export async function heldAt(main: MainDb, subdomain: string): Promise<{ id: string; region: string } | null> {
  const [held] = await main
    .select({ id: workspaceList.id, region: workspaceList.dataRegion })
    .from(workspaceList)
    .where(and(eq(workspaceList.slug, subdomain), isNull(workspaceList.databaseName)));
  return held ?? null;
}

/**
 * This unfinished sign-up, if the email and password are its own; else null. db: its region's, or null with no sign-up to
 * check. Always one password's work, so the time taken doesn't tell a wrong email from a wrong password (#104).
 */
export async function checkSignUpPassword(
  db: RegionDb | null,
  id: string | null,
  { email, password }: { email: string; password: string },
): Promise<UnfinishedSignUp | null> {
  const signUp = db && id ? await findSignUp(db, id) : null;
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
export async function sendVerificationEmail(
  { db, region, mailer }: { db: RegionDb; region: string; mailer: Mailer },
  { id, email }: Pick<UnfinishedSignUp, "id" | "email">,
): Promise<void> {
  const token = `${id}.${randomBytes(32).toString("base64url")}`;
  const linkExpiresAt = new Date(Date.now() + VERIFICATION_LINK_MS);
  let serviceId: string | null;
  try {
    const link = `${deployment().rootUrl}/verify-email?region=${region}&token=${encodeURIComponent(token)}`;
    ({ id: serviceId } = await mailer.send({ ...verificationEmail(email, link), region }));
  } catch (error) {
    // The sign-up stands, and so does its last link: "Send the email again" is on the holding page.
    console.error("Verification email not sent for sign-up:", id, String(error));
    return;
  }
  // Not if its address changed meanwhile: this link went to the old one.
  await db
    .update(unfinishedSignUp)
    .set({ linkHash: hashToken(token), linkExpiresAt, emailServiceId: serviceId, emailBouncedAt: null })
    .where(and(eq(unfinishedSignUp.id, id), eq(unfinishedSignUp.email, email)));
}

// Apple refused a shorter version, which was little more than its link (#274): test any new wording on a real iCloud inbox.
function verificationEmail(to: string, link: string): Omit<Mail, "region"> {
  const why =
    "Thanks for signing up to ChatNow, the shared inbox for your team's customer emails. " +
    "Before we open your helpdesk, we need to know that this email address is yours.";
  const ignore = "The link works for 24 hours. If you didn't sign up, you can ignore this email: nothing will be opened in your name.";
  const help = `Questions? Write to ${supportEmail()} and we'll help.`;
  return {
    to,
    subject: "Confirm your email address",
    text: `${why}\n\nConfirm your email address:\n${link}\n\n${ignore}\n\n${help}`,
    html: `<p>${why}</p><p><a href="${link.replaceAll("&", "&amp;")}">Confirm your email address</a></p><p>${ignore}</p><p>${help}</p>`,
  };
}
