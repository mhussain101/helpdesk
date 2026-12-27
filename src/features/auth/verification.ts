// Finishing a sign-up: the link in the verification email, and what the holding page shows until it is opened.
import { and, eq, gt, isNotNull } from "drizzle-orm";
import type { MainDb, RegionDb, RegionDbs } from "@/db/client";
import { workspaceList } from "@/db/main-schema";
import { unfinishedSignUp, verifiedStaffEmail } from "@/db/schema";
import { account, user as staffLogin, verification } from "@/db/workspace-schema";
import type { WorkspaceDb, WorkspaceDirectory } from "@/db/workspaces";
import { isRegion } from "@/lib/regions";
import { startHandover } from "./handover";
import { findSignUp, hashToken, linkWorks, signUpIdIn, signUpOfBrowserIn, type UnfinishedSignUp } from "./unfinished-sign-ups";

export const PENDING_COOKIE = "helpdesk_pending_verification";

export type HoldingPageView =
  | { redirect: string }
  | { email: string; action: "sign-out" }
  | { email: string; action: "sign-in"; signInHref: string };

/**
 * What the "Check your email" page shows. A browser that waits for the email, because it signed up or signed in there,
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
 * hand-over: a browser that waits on the sign-up; handover is the one-time token that signs it in at its workspace's
 * subdomain (./handover). verified: any other browser, which must sign in with the password. not-set-up: the workspace's
 * database couldn't be made just now; the sign-up is as it was, and the same link finishes it later (#215).
 */
export type VerifyResult =
  | { status: "invalid" }
  | { status: "not-set-up" }
  | { status: "verified"; email: string; subdomain: string }
  | { status: "hand-over"; email: string; subdomain: string; handover: string };

type Deps = { main: MainDb; workspaces: WorkspaceDirectory };
/** A link: the data region it names (#219), and its token. */
type Link = { region: string; token: string };

/**
 * Finishes the sign-up the link is for (#215, #216, ADR-0010): turns the subdomain it holds in the main database into a
 * workspace with a database of its own (#75), with the person's login in it as its owner, and leaves nothing of them in the
 * region database but the email, for "Forgot your subdomain?". When a step fails, the sign-up and its link stay as they were,
 * and every step can be done again.
 * region: the data region the link names, the only one looked in. cookie: the browser's, if it waits on a sign-up.
 * headers: the browser's request; its user agent binds the hand-over to it.
 */
export async function verifyLink(
  { regionDbs, headers, ...deps }: Deps & { regionDbs: RegionDbs; headers?: Headers },
  { region, token, cookie }: { region: string | null; token: string; cookie?: string },
): Promise<VerifyResult> {
  const { main, workspaces } = deps;
  // Say why in the server log (never the token or the email address).
  const refuse = (why: string): VerifyResult => {
    console.warn("Verification link refused:", why);
    return { status: "invalid" };
  };
  if (region === null || !isRegion(region)) return refuse("it names no data region of ours");
  const link = { region, token };
  const db = await regionDbs(region);
  const signUp = await findSignUp(db, signUpIdIn(token));
  if (!signUp) return (await alreadyFinished(deps, link)) ?? refuse("no such sign-up");
  if (!linkWorks(signUp, token)) return refuse("expired, or a newer link was sent");

  const { id, email } = signUp;
  const sameBrowser = (await signUpOfBrowserIn({ db, region }, cookie))?.id === id;
  let finished: boolean;
  try {
    finished = await finish({ db, workspaces }, id, token);
  } catch (error) {
    console.error("Workspace not set up at verification; the same link tries again:", id, String(error));
    return { status: "not-set-up" };
  }
  // The same link pressed twice at once: the other press has just finished it.
  if (!finished && !(await alreadyFinished(deps, link))) return refuse("the sign-up changed meanwhile");
  const [{ subdomain }] = await main.select({ subdomain: workspaceList.slug }).from(workspaceList).where(eq(workspaceList.id, id));
  if (!sameBrowser) return { status: "verified", email, subdomain };
  const handover = await startHandover(await workspaces.open(id), { userId: id, userAgent: headers?.get("user-agent") ?? null });
  return { status: "hand-over", email, subdomain, handover };
}

/**
 * Makes the workspace and takes the sign-up out of the region database, all while holding the sign-up's row, so a change of
 * address or the daily cleanup at this moment waits, and then finds it gone. False, with nothing done, when the sign-up went
 * or its link was replaced since it was looked up.
 * The main database records the workspace before the region's lets go of the sign-up. If the second step is lost, the
 * sign-up is still waiting and its link does all this again.
 */
async function finish({ db, workspaces }: { db: RegionDb; workspaces: WorkspaceDirectory }, id: string, token: string): Promise<boolean> {
  return db.transaction(async (tx) => {
    const [signUp] = await tx.select().from(unfinishedSignUp).where(eq(unfinishedSignUp.id, id)).for("update");
    if (!signUp || !linkWorks(signUp, token)) return false;
    const { email, workspaceName: name, timezone } = signUp;
    let written = false;
    await workspaces.provision(id, { name, timezone }, async (own) => {
      await writeLogin(own, signUp, token);
      written = true;
    });
    // Recorded by an earlier try, perhaps before a change of address.
    if (!written) await writeLogin(await workspaces.open(id), signUp, token);
    await tx.insert(verifiedStaffEmail).values({ email, workspaceId: id }).onConflictDoNothing();
    // Its browsers go with it.
    await tx.delete(unfinishedSignUp).where(eq(unfinishedSignUp.id, id));
    return true;
  });
}

const finishedLink = (token: string) => `sign-up-link:${hashToken(token)}`;

/** Writes the owner's login into the workspace's own database. It has the sign-up's ID, so a second try writes the same one. */
async function writeLogin(own: WorkspaceDb, signUp: UnfinishedSignUp, token: string) {
  const { id, email, passwordHash: password } = signUp;
  const name = email.split("@")[0];
  await own.transaction(async (to) => {
    await to
      .insert(staffLogin)
      .values({ id, name, email, emailVerified: true, role: "owner", createdAt: signUp.firstSubmittedAt })
      .onConflictDoUpdate({ target: staffLogin.id, set: { name, email } });
    await to.insert(account).values({ id, accountId: id, providerId: "credential", userId: id, password }).onConflictDoNothing();
    // For alreadyFinished, while the link's 24 hours last.
    const link = { identifier: finishedLink(token), value: id, expiresAt: signUp.linkExpiresAt! };
    await to.insert(verification).values({ id, ...link }).onConflictDoUpdate({ target: verification.id, set: link });
  });
}

/** The link that finished a sign-up, pressed again: on to its workspace's sign-in page. Null if it isn't one, names another region, or is over 24 hours old. */
async function alreadyFinished({ main, workspaces }: Deps, { region, token }: Link): Promise<VerifyResult | null> {
  const [workspace] = await main
    .select({ id: workspaceList.id, subdomain: workspaceList.slug })
    .from(workspaceList)
    .where(and(eq(workspaceList.id, signUpIdIn(token)), eq(workspaceList.dataRegion, region), isNotNull(workspaceList.databaseName)));
  if (!workspace) return null;
  const own = await workspaces.open(workspace.id);
  const [login] = await own
    .select({ email: staffLogin.email })
    .from(verification)
    .innerJoin(staffLogin, eq(staffLogin.id, verification.value))
    .where(and(eq(verification.identifier, finishedLink(token)), gt(verification.expiresAt, new Date())));
  return login ? { status: "verified", email: login.email, subdomain: workspace.subdomain } : null;
}
