// For tests: workspaces with their own database and staff logins (#215), and owners who signed up (#475), without a mail to read or a page to click.
import type { MainDb, RegionDbs } from "@/db/client";
import { user } from "@/db/workspace-schema";
import { changeSubdomain, hold } from "@/db/workspace-list";
import type { WorkspaceDb, WorkspaceDirectory } from "@/db/workspaces";
import { signUpOwner, type SignUpInput, type SignUpResult } from "@/features/auth/sign-up";
import { verifyLink } from "@/features/auth/verification";
import { createAuth, type Auth } from "@/lib/auth";
import { confirmLinkIn, testChatNowMail, type ConfirmLink, type TestChatNowMail } from "./chatnow-emails";
import { DEFAULT_REGION } from "./databases";

export type Staff = Pick<typeof user.$inferInsert, "id" | "email" | "name"> & Partial<typeof user.$inferInsert>;

/** A workspace as a finished sign-up leaves it, with these staff: "owner" unless their role says otherwise. Returns its database. */
export async function makeWorkspace(
  { main, workspaces }: { main: MainDb; workspaces: WorkspaceDirectory },
  { id, name, slug, timezone = null, dataRegion = DEFAULT_REGION }: { id: string; name: string; slug: string; timezone?: string | null; dataRegion?: string },
  staff: Staff[] = [],
): Promise<WorkspaceDb> {
  if ((await hold(main, { id, subdomain: slug, region: dataRegion })) === "taken") throw new Error(`Taken: ${slug}`);
  await workspaces.provision(id, { name, timezone }, async (db) => {
    for (const person of staff) await db.insert(user).values({ role: "owner", emailVerified: true, ...person });
  });
  return workspaces.open(id);
}

/** Changes a workspace's subdomain, as often as a test likes. The one it leaves is kept for it for 90 days from now. */
export async function moveTo(main: MainDb, id: string, subdomain: string, now = new Date()): Promise<void> {
  const changed = await changeSubdomain(main, id, subdomain, now, { changes: 1000, withinMs: 1 });
  if (!changed.ok) throw new Error(`Not moved to ${subdomain}: ${changed.why}`);
}

/** Who signs up: their address, and whatever else is different about them. */
export type OwnerValues = { email: string } & Partial<SignUpInput>;

/** What someone fills in to sign up, for a test that calls signUpOwner() itself because it checks the answer, or because the email can't go. */
export function signUpValues({ email, ...values }: OwnerValues): SignUpInput {
  return { email, password: "correct-horse-1", workspaceName: "Acme", workspaceAddress: email.split("@")[0], timezone: "Europe/London", dataRegion: DEFAULT_REGION, ...values };
}

/** What signUpOwner() answers, and the link in the sign-up's email. */
export type SignedUpOwner = Extract<SignUpResult, { ok: true }> & { link: ConfirmLink };

/**
 * An owner who has signed up and not yet confirmed. Throws when the sign-up is refused or its email doesn't go.
 * chat: what the email is sent with, and the test's mailbox: one of its own unless a test gives one.
 */
export async function signedUpOwner(
  { regionDbs, main, chat = testChatNowMail(regionDbs) }: { regionDbs: RegionDbs; main: MainDb; chat?: TestChatNowMail },
  values: OwnerValues,
): Promise<SignedUpOwner> {
  const before = chat.mails.length;
  const signedUp = await signUpOwner({ regionDbs, main, chatNow: chat.chatNow }, signUpValues(values));
  if (!signedUp.ok) throw new Error(`Sign-up refused: ${JSON.stringify(signedUp.fieldErrors)}`);
  const mail = chat.mails.slice(before).find(({ to }) => to === signedUp.email);
  if (!mail) throw new Error("The sign-up's email didn't go");
  return { ...signedUp, link: confirmLinkIn(mail) };
}

export type VerifiedOwner = { userId: string; workspaceId: string; subdomain: string; db: WorkspaceDb; auth: Auth; chat: TestChatNowMail };

/**
 * Signs up and opens the emailed link in another browser, so nobody is signed in. db and auth: the new workspace's own.
 * chat: what the sign-up and its logins send ChatNow emails with, its own unless a test gives one. The sign-up's email is in its list.
 */
export async function verifiedOwner(
  { regionDbs, main, workspaces, chat = testChatNowMail(regionDbs) }: { regionDbs: RegionDbs; main: MainDb; workspaces: WorkspaceDirectory; chat?: TestChatNowMail },
  values: OwnerValues,
): Promise<VerifiedOwner> {
  const { workspaceId, workspaceSlug: subdomain, link } = await signedUpOwner({ regionDbs, main, chat }, values);
  const verified = await verifyLink({ regionDbs, main, workspaces }, link);
  if (verified.status !== "verified") throw new Error(`Not verified: ${verified.status}`);
  const db = await workspaces.open(workspaceId);
  const region = values.dataRegion ?? DEFAULT_REGION;
  const auth = createAuth(db, { regionDb: await regionDbs(region), main, workspaceId, region, chatNow: chat.chatNow, nextjs: false });
  return { userId: workspaceId, workspaceId, subdomain, db, auth, chat };
}
