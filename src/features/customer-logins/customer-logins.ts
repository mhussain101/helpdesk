// Customers' logins (#479, ADR 0015, docs/requirements/later/portal.md): signing up, the emailed link that makes the login, signing in
// and out, and who the signed-in customer is. Everything takes the workspace of the subdomain the page is at (requirePublicWorkspace),
// so a login works only there. A page or action calls ./current-customer or ./actions.
//
// A sign-up stands alone (decision 151): it looks no email up, so nothing tells whether an address has a login, or who is a customer.
// Which email goes, if any, is decided by emailSignUpLink, once the page has answered.
import { createHash, randomBytes } from "node:crypto";
import { isAPIError } from "better-auth/api";
import { hashPassword, verifyPassword } from "better-auth/crypto";
import { and, desc, eq, gt, or, sql } from "drizzle-orm";
import { customer, customerAccount, customerLogin, customerSignUp, customerSignUpBrowser } from "@/db/workspace-schema";
import type { WorkspaceDb } from "@/db/workspaces";
import { loginEmail } from "@/features/auth/login-email";
import { leakedPasswordError, newPassword } from "@/features/auth/password-rule";
import { recordLoginConfirm, recordLoginExists, send, type Sender } from "@/features/customer-email/customer-email";
import { customerFor, customerName, fillName, hasEmail, isId, rememberAddress } from "@/features/customers/customers";
import { parseNames } from "@/features/onboarding/onboarding";
import { deployment, workspaceOrigin } from "@/features/tenancy/site";
import { NOT_CHECKED, NOT_TICKED, type BotCheck } from "@/features/web-form/bot-check";
import { isPasswordStill, requestIp } from "@/lib/auth-parts";
import type { LeakedPasswords } from "@/lib/leaked-passwords";
import type { CustomerAuth } from "./auth";
import { customerResendPresses, failedCustomerSignIns } from "./ip-limit";
import { clearWrongPasswords, countWrongPassword, isLocked } from "./lockout";
import { customerToEmail } from "./may-be-emailed";
import { countSignUpEmail, nextSignUpEmail, type NextSignUpEmail } from "./sign-up-emails";

/** How long a sign-up's link works, and a browser waits for it, from when its email was asked for. */
export const SIGN_UP_LINK_MS = 24 * 60 * 60 * 1000;

/** For a link or a cookie: nobody can guess it. */
export const newSecret = () => randomBytes(32).toString("base64url");
const hashOf = (secret: string) => createHash("sha256").update(secret).digest("hex");

export type SignUpInput = { firstName: string; surname: string; email: string; password: string };
export type SignUpErrors = Partial<Record<keyof SignUpInput | "botCheck", string>>;

export type SignUpResult =
  /**
   * emailDue: whether its address may have one more email (./sign-up-emails): then call emailSignUpLink with signUpId. waiting: the value of
   * this browser's cookie, for waitingSignUp, sendAgain and openSignUpLink.
   */
  | { ok: true; signUpId: string; emailDue: boolean; waiting: string }
  | { ok: false; fieldErrors: SignUpErrors }
  /** A refusal that isn't about one field. */
  | { ok: false; problem: string };

/**
 * Keeps a sign-up, with the browser that waits for its link. It makes no customer and no login. botCheck: in the input, the token of
 * the box; it works once, so it is checked last. ip: the sender's, or null if unknown.
 */
export async function signUp(
  deps: { db: WorkspaceDb; leakedPasswords: LeakedPasswords; botCheck: BotCheck; ip: string | null },
  raw: SignUpInput & { botCheck: string },
): Promise<SignUpResult> {
  const names = parseNames(raw);
  const email = loginEmail.safeParse(raw.email);
  const password = newPassword.safeParse(raw.password);
  const notTicked: SignUpErrors = raw.botCheck ? {} : { botCheck: NOT_TICKED };
  if (!names.ok || !email.success || !password.success) {
    const fieldErrors: SignUpErrors = { ...(names.ok ? {} : names.fieldErrors), ...notTicked };
    if (!email.success) fieldErrors.email = email.error.issues[0].message;
    if (!password.success) fieldErrors.password = password.error.issues[0].message;
    return { ok: false, fieldErrors };
  }
  const leaked = await leakedPasswordError(deps.leakedPasswords, password.data);
  if (leaked) return { ok: false, fieldErrors: { password: leaked, ...notTicked } };
  if (!raw.botCheck) return { ok: false, fieldErrors: notTicked };
  const checked = await deps.botCheck(raw.botCheck, deps.ip);
  if (checked === "refused") return { ok: false, fieldErrors: { botCheck: NOT_TICKED } };
  if (checked === "unreachable") return { ok: false, problem: NOT_CHECKED };

  const { firstName, surname } = names;
  const passwordHash = await hashPassword(password.data);
  const { signUpId, waiting } = await deps.db.transaction(async (tx) => {
    const [{ id }] = await tx.insert(customerSignUp).values({ firstName, surname, email: email.data, passwordHash }).returning({ id: customerSignUp.id });
    return { signUpId: id, waiting: await rememberBrowser(tx, id) };
  });
  return { ok: true, signUpId, emailDue: await countSignUpEmail(deps.db, email.data, { wait: false }), waiting };
}

/** Has a browser wait for this sign-up's link. The value of its cookie. */
async function rememberBrowser(tx: Pick<WorkspaceDb, "insert">, signUpId: string): Promise<string> {
  const waiting = newSecret();
  await tx.insert(customerSignUpBrowser).values({ secretHash: hashOf(waiting), signUpId, expiresAt: new Date(Date.now() + SIGN_UP_LINK_MS) });
  return waiting;
}

/** Since when this customer has a login, for what staff see of them (#482), or null without one. An unfinished sign-up is none. */
export async function loginSince(db: WorkspaceDb, customerId: string): Promise<Date | null> {
  const [found] = await db.select({ since: customerLogin.createdAt }).from(customerLogin).where(eq(customerLogin.customerId, customerId));
  return found?.since ?? null;
}

/** "Has a login since 26 Dec 2026", in the workspace's time zone, or "No login" (#482). since: what loginSince() says. */
export function loginLine(since: Date | null, timezone: string): string {
  if (!since) return "No login";
  const date = new Intl.DateTimeFormat("en-GB", { timeZone: timezone, day: "numeric", month: "short", year: "numeric" }).format(since);
  return `Has a login since ${date}`;
}

/** Whether this address (in lower case) has a login, or is now that of a customer who has one. */
async function hasLogin(tx: Pick<WorkspaceDb, "select">, email: string): Promise<boolean> {
  const found = await tx
    .select({ id: customerLogin.id })
    .from(customerLogin)
    .innerJoin(customer, eq(customer.id, customerLogin.customerId))
    .where(or(eq(customerLogin.email, email), hasEmail(email)))
    .limit(1);
  return found.length > 0;
}

/** Whether this address (in lower case) has a login that may be emailed about: ./may-be-emailed. */
async function loginMayBeEmailed(tx: Pick<WorkspaceDb, "select">, email: string): Promise<boolean> {
  const found = await tx.select({ id: customerLogin.id }).from(customerLogin).innerJoin(customer, customerToEmail).where(eq(customerLogin.email, email));
  return found.length > 0;
}

/**
 * Emails a sign-up its link, which works from now and is then its only one; or, when its address has a login, that it has one (#489), which
 * changes nothing. Nothing goes to a suspended customer or the sample customer, nor past the day's limit (#481). When no link goes, or the
 * email can't be handed over, its last link still works.
 * Call it once the page has answered, as how long it takes would tell which, and only for an email that was counted (signUp, sendAgain).
 */
export async function emailSignUpLink(by: Sender, signUpId: string): Promise<void> {
  const token = `${signUpId}.${newSecret()}`;
  const due = await by.db.transaction(async (tx) => {
    const [signUp] = await tx
      .select({ email: customerSignUp.email, linkHash: customerSignUp.linkHash, linkExpiresAt: customerSignUp.linkExpiresAt })
      .from(customerSignUp)
      .where(eq(customerSignUp.id, signUpId))
      .for("update");
    if (!signUp) return null;
    if (await hasLogin(tx, signUp.email)) return (await loginMayBeEmailed(tx, signUp.email)) ? { exists: await recordLoginExists(tx, signUp.email, new Date()) } : null;
    const email = await recordLoginConfirm(tx, signUp.email, new Date());
    if (email.refused) return null;
    await tx
      .update(customerSignUp)
      .set({ linkHash: hashOf(token), linkExpiresAt: new Date(Date.now() + SIGN_UP_LINK_MS) })
      .where(eq(customerSignUp.id, signUpId));
    return { email, lastLink: { linkHash: signUp.linkHash, linkExpiresAt: signUp.linkExpiresAt } };
  });
  if (!due) return;
  const portal = `${workspaceOrigin(by.workspace.slug, deployment())}/portal`;
  if (due.exists) {
    await send(by, due.exists, { link: `${portal}/sign-in`, passwordLink: `${portal}/forgot-password` });
    return;
  }
  const sent = await send(by, due.email, { link: `${portal}/confirm?token=${token}` });
  // Unless a later email has replaced the link meanwhile.
  if (!sent) await by.db.update(customerSignUp).set(due.lastLink).where(and(eq(customerSignUp.id, signUpId), eq(customerSignUp.linkHash, hashOf(token))));
}

/** The sign-up that this browser waits on, by its cookie, for "Check your email". Null: none, too long ago, or finished since. */
export async function waitingSignUp(db: Pick<WorkspaceDb, "select">, waiting: string | undefined): Promise<{ id: string; email: string } | null> {
  if (!waiting) return null;
  const [found] = await db
    .select({ id: customerSignUp.id, email: customerSignUp.email })
    .from(customerSignUpBrowser)
    .innerJoin(customerSignUp, eq(customerSignUp.id, customerSignUpBrowser.signUpId))
    .where(and(eq(customerSignUpBrowser.secretHash, hashOf(waiting)), gt(customerSignUpBrowser.expiresAt, new Date())));
  return found ?? null;
}

export type SendAgainResult =
  /**
   * An email may go: call emailSignUpLink with signUpId. The browser waits for its link, so its cookie lasts SIGN_UP_LINK_MS from now.
   * next: when one more may. "limit" if this was its address's third.
   */
  | { state: "sent"; signUpId: string; next: NextSignUpEmail }
  /** Nothing goes, for its address's minute or its 3 emails. "ready": its minute ended just now. */
  | NextSignUpEmail
  /** Too many presses from this IP address here (./ip-limit). */
  | { state: "too-many" }
  /** This browser waits on no sign-up, or on one that is finished. */
  | { state: "not-waiting" };

/**
 * "Send the email again", for the sign-up that this browser waits on. Only a press that may send an email counts for the IP address, whoever's
 * the sign-up's address is: a suspended customer's counts too, or the sixth press would tell. ip: the browser's, or null if unknown.
 */
export async function sendAgain({ db, ip }: { db: WorkspaceDb; ip: string | null }, waiting: string | undefined): Promise<SendAgainResult> {
  const signUp = await waitingSignUp(db, waiting);
  if (!waiting || !signUp) return { state: "not-waiting" };
  const next = await nextSignUpEmail(db, signUp.email);
  if (next.state !== "ready") return next;
  if (ip && (await customerResendPresses.isUsedUp(db, ip, new Date()))) return { state: "too-many" };
  // Another press at this moment was first.
  if (!(await countSignUpEmail(db, signUp.email, { wait: true }))) return nextSignUpEmail(db, signUp.email);
  if (ip) await customerResendPresses.count(db, ip, new Date());
  await db
    .update(customerSignUpBrowser)
    .set({ expiresAt: new Date(Date.now() + SIGN_UP_LINK_MS) })
    .where(eq(customerSignUpBrowser.secretHash, hashOf(waiting)));
  return { state: "sent", signUpId: signUp.id, next: await nextSignUpEmail(db, signUp.email) };
}

/** auth: the customers' logins of this workspace. headers: the browser's request. */
type Visit = { auth: CustomerAuth; headers?: Headers };

export type OpenedLink =
  /** The browser was waiting for this link, and is now signed in. */
  | { outcome: "signed-in" }
  /** The link made the login, now or before, and this browser is not signed in. email: the login's. */
  | { outcome: "confirmed"; email: string }
  /** Too old, unknown, its address got a login by another sign-up, or staff changed its customer's address as it was opened. */
  | { outcome: "gone" };

/**
 * Opening a sign-up's link makes the login, for the customer with that address or a new one, and ends every other sign-up for it.
 * waiting: this browser's cookie. Only the first opening signs in, and only the browser that was waiting for it.
 */
export async function openSignUpLink(
  { db, auth, headers }: Visit & { db: WorkspaceDb },
  { token, waiting }: { token: string; waiting?: string },
): Promise<OpenedLink> {
  const made = await makeLogin(db, token, waiting);
  if (!made) return { outcome: "gone" };
  const confirmed = { outcome: "confirmed", email: made.email } as const;
  if (!made.waitedHere) return confirmed;
  const { ok } = await auth.api.openSession({ body: { userId: made.loginId }, headers });
  return ok ? { outcome: "signed-in" } : confirmed;
}

type Made = { loginId: string; email: string; waitedHere: boolean };

/** The login that this link made before, if it isn't too old yet. Never signs in, so waitedHere is false. */
async function loginMadeBy(db: Pick<WorkspaceDb, "select">, token: string): Promise<Made | null> {
  const [found] = await db
    .select({ loginId: customerLogin.id, email: customerLogin.email })
    .from(customerLogin)
    .where(and(eq(customerLogin.signUpLinkHash, hashOf(token)), gt(customerLogin.signUpLinkExpiresAt, new Date())));
  return found ? { ...found, waitedHere: false } : null;
}

/** All of it or none. waitedHere: whether this browser signed up. */
async function makeLogin(db: WorkspaceDb, token: string, waiting: string | undefined): Promise<Made | null> {
  const id = token.split(".")[0];
  if (!isId(id)) return null;
  return db.transaction(async (tx) => {
    const [asked] = await tx.select({ email: customerSignUp.email }).from(customerSignUp).where(eq(customerSignUp.id, id));
    if (!asked) return loginMadeBy(tx, token);
    // One link of an address at a time: another opened at this moment waits, and then finds its sign-up gone.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${`customer-login:${asked.email}`}, 0))`);
    const [found] = await tx
      .select()
      .from(customerSignUp)
      .where(and(eq(customerSignUp.id, id), eq(customerSignUp.linkHash, hashOf(token)), gt(customerSignUp.linkExpiresAt, new Date())));
    if (!found) return loginMadeBy(tx, token);
    if (await hasLogin(tx, found.email)) return null;
    const { email, passwordHash: password, linkHash: signUpLinkHash, linkExpiresAt: signUpLinkExpiresAt } = found;
    const name = `${found.firstName} ${found.surname}`;
    const waitedHere = (await waitingSignUp(tx, waiting))?.id === id;

    const customerId = await customerFor(tx, email, name);
    await fillName(tx, email, name);
    // Staff changed the customer's address at this moment (#487): this link was proven for the old one.
    if (!(await rememberAddress(tx, email))) return null;
    const [{ loginId }] = await tx
      .insert(customerLogin)
      .values({ customerId, name, email, emailVerified: true, signUpLinkHash, signUpLinkExpiresAt })
      .returning({ loginId: customerLogin.id });
    await tx.insert(customerAccount).values({ accountId: loginId, providerId: "credential", userId: loginId, password });
    // Their waiting browsers go with them.
    await tx.delete(customerSignUp).where(eq(customerSignUp.email, email));
    return { loginId, email, waitedHere };
  });
}

/** How many of an address's unfinished sign-ups a sign-in looks at: as many as are sent an email in a day (./sign-up-emails). */
const SIGN_UPS_CHECKED = 3;

/**
 * The unfinished sign-up of this address (in lower case) with this password, or null; the newest, if several have it. Always the same password
 * work, however many sign-ups there are, so that the time taken doesn't tell.
 */
async function signUpWithPassword(db: WorkspaceDb, email: string, password: string): Promise<string | null> {
  const newest = await db
    .select({ id: customerSignUp.id, hash: customerSignUp.passwordHash })
    .from(customerSignUp)
    .where(eq(customerSignUp.email, email))
    .orderBy(desc(customerSignUp.createdAt))
    .limit(SIGN_UPS_CHECKED);
  let found: string | null = null;
  for (let i = 0; i < SIGN_UPS_CHECKED; i++) {
    const signUp = newest.at(i);
    if (!signUp) await hashPassword(password);
    else if (await verifyPassword({ hash: signUp.hash, password })) found ??= signUp.id;
  }
  return found;
}

/** Has a browser wait on a sign-up found a moment ago. Its cookie's value, or null when the sign-up's link was opened meanwhile. */
async function waitOn(db: WorkspaceDb, signUpId: string): Promise<string | null> {
  return db.transaction(async (tx) => {
    const [still] = await tx.select({ id: customerSignUp.id }).from(customerSignUp).where(eq(customerSignUp.id, signUpId)).for("key share");
    return still ? rememberBrowser(tx, signUpId) : null;
  });
}

export type SignInResult =
  /** Signed in. */
  | { ok: true }
  /**
   * The password is that of an unfinished sign-up, which this browser now waits on (#490): nobody is signed in. waiting: its cookie's value,
   * as signUp gives.
   */
  | { ok: false; error: "unconfirmed"; waiting: string }
  /** too-many: this IP address has failed too often here (./ip-limit), whatever was typed. */
  | { ok: false; error: "wrong" | "too-many" }
  /** Too many wrong passwords in a row (./lockout), whatever was typed. newLock: for emailLocked, when this try locked the login; else null. */
  | { ok: false; error: "locked"; newLock: string | null };

/**
 * Signs this browser in. An address without a login and a wrong password get one answer, until wrong ones lock the login. A password that isn't
 * the login's is tried against the address's unfinished sign-ups. One that fits counts nothing, unless the address has a login: for that one it
 * is a wrong password like any other, or someone could guess it for ever by signing up with each guess first.
 */
export async function signIn({ db, auth, headers }: Visit & { db: WorkspaceDb }, input: { email: string; password: string }): Promise<SignInResult> {
  const email = input.email.trim().toLowerCase();
  const ip = headers ? requestIp(headers) : null;
  if (ip && (await failedCustomerSignIns.isUsedUp(db, ip, new Date()))) return { ok: false, error: "too-many" };
  if (await isLocked(db, email)) return { ok: false, error: "locked", newLock: null };
  const refused = async (): Promise<SignInResult> => {
    // First, so that many guesses at once can't get past the lock while the sign-ups are looked at.
    const { login, locked, newLock } = await countWrongPassword(db, email);
    const signUpId = await signUpWithPassword(db, email, input.password);
    // Asked again: other tries from this IP address may have used it up meanwhile.
    const usedUp = ip !== null && (await failedCustomerSignIns.isUsedUp(db, ip, new Date()));
    if (ip && (login || !signUpId)) await failedCustomerSignIns.count(db, ip, new Date());
    if (locked) return { ok: false, error: "locked", newLock };
    if (usedUp) return { ok: false, error: "too-many" };
    const waiting = signUpId && (await waitOn(db, signUpId));
    return waiting ? { ok: false, error: "unconfirmed", waiting } : { ok: false, error: "wrong" };
  };
  try {
    const { token, user } = await auth.api.signInEmail({ body: { email, password: input.password }, headers });
    const context = await auth.$context;
    // Reset at this moment, by ./password-reset: the old password mustn't stay signed in beside the new one (#554).
    if (!(await isPasswordStill(context, user.id, input.password))) {
      await context.internalAdapter.deleteSession(token);
      return refused();
    }
    if (await clearWrongPasswords(db, email)) return { ok: true };
    // Locked by other tries at this moment: many guesses at once mustn't get past the lock.
    await context.internalAdapter.deleteSession(token);
    return { ok: false, error: "locked", newLock: null };
  } catch (error) {
    if (!isAPIError(error)) throw error;
    return refused();
  }
}

/** Signs this browser out, and no other. */
export async function signOut({ auth, headers }: Visit): Promise<void> {
  await auth.api.signOut({ headers: headers ?? new Headers() });
}

/**
 * id: of the customer, not of their login. name: what they are called, on their record. initials: of its first and last words. timezone: the one they
 * chose (chooseTimezone), or null while they have chosen none.
 */
export type SignedInCustomer = { id: string; name: string; initials: string; email: string; timezone: string | null };

function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/);
  const ends = words.length > 1 ? [words[0], words.at(-1)!] : words;
  return ends.map((word) => (Array.from(word)[0] ?? "").toLocaleUpperCase()).join("");
}

/** The customer who is signed in in this browser, or null. */
export async function signedInCustomer({ db, auth, headers }: Visit & { db: WorkspaceDb }): Promise<SignedInCustomer | null> {
  const session = await auth.api.getSession({ headers: headers ?? new Headers() });
  if (!session) return null;
  const [found] = await db
    .select({ id: customer.id, name: customer.name, email: customer.email, timezone: customerLogin.timezone })
    .from(customerLogin)
    .innerJoin(customer, eq(customer.id, customerLogin.customerId))
    .where(eq(customerLogin.id, session.user.id));
  if (!found) return null;
  const name = customerName(found);
  return { id: found.id, name, initials: initialsOf(name), email: found.email, timezone: found.timezone };
}

/**
 * The time zone a customer chose in Profile (#528), for every time the portal shows them, in every browser they sign in from. It is stored with
 * their login and goes when that ends (decision 167). timezone: a place, as placeTimezone (src/features/auth/timezone.ts) spells it.
 */
export async function chooseTimezone(tx: Pick<WorkspaceDb, "update">, customerId: string, timezone: string): Promise<void> {
  await tx.update(customerLogin).set({ timezone, updatedAt: new Date() }).where(eq(customerLogin.customerId, customerId));
}
