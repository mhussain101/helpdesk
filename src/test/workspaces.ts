// For tests: workspaces with their own database and staff logins (#215), without a mail to read or a page to click.
import type { MainDb, RegionDbs } from "@/db/client";
import { user } from "@/db/workspace-schema";
import { changeSubdomain, hold } from "@/db/workspace-list";
import type { WorkspaceDb, WorkspaceDirectory } from "@/db/workspaces";
import { signUpOwner, type SignUpInput } from "@/features/auth/sign-up";
import { verifyLink } from "@/features/auth/verification";
import { createAuth, type Auth } from "@/lib/auth";
import type { Mailer } from "@/lib/mailer";
import { testChatNowMail, type TestChatNowMail } from "./chatnow-emails";
import { DEFAULT_REGION } from "./databases";

type Staff = Pick<typeof user.$inferInsert, "id" | "email" | "name"> & Partial<typeof user.$inferInsert>;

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

/** What a verification link says, or the first one in this text: the data region and the token, for verifyLink. */
export function linkIn(text: string): { region: string | null; token: string } {
  const { searchParams } = new URL(text.match(/https?:\/\/\S+\/verify-email\?\S+/)![0]);
  return { region: searchParams.get("region"), token: searchParams.get("token")! };
}

export type VerifiedOwner = { userId: string; workspaceId: string; subdomain: string; db: WorkspaceDb; auth: Auth; chat: TestChatNowMail };

/**
 * Signs up and opens the emailed link in another browser, so nobody is signed in. db and auth: the new workspace's own.
 * chat: what its logins send ChatNow emails with, which a test can make fail. Every email goes on to mailer, the sign-up's too.
 */
export async function verifiedOwner(
  { regionDbs, main, workspaces, mailer }: { regionDbs: RegionDbs; main: MainDb; workspaces: WorkspaceDirectory; mailer: Mailer },
  { email, ...values }: { email: string } & Partial<SignUpInput>,
): Promise<VerifiedOwner> {
  let link: string | undefined;
  const reading: Mailer = {
    send(mail) {
      link = mail.text.match(/\S+\/verify-email\?\S+/)?.[0] ?? link;
      return mailer.send(mail);
    },
  };
  const signedUp = await signUpOwner(
    { regionDbs, main, mailer: reading },
    { email, password: "correct-horse-1", workspaceName: "Acme", workspaceAddress: email.split("@")[0], timezone: "Europe/London", dataRegion: DEFAULT_REGION, ...values },
  );
  if (!signedUp.ok) throw new Error(`Sign-up refused: ${JSON.stringify(signedUp.fieldErrors)}`);
  if (!link) throw new Error("No verification email.");
  const verified = await verifyLink({ regionDbs, main, workspaces }, linkIn(link));
  if (verified.status !== "verified") throw new Error(`Not verified: ${verified.status}`);
  const { workspaceId, workspaceSlug: subdomain } = signedUp;
  const db = await workspaces.open(workspaceId);
  const region = values.dataRegion ?? DEFAULT_REGION;
  const chat = testChatNowMail(regionDbs, { through: mailer });
  const auth = createAuth(db, { regionDb: await regionDbs(region), main, workspaceId, region, chatNow: chat.chatNow, nextjs: false });
  return { userId: workspaceId, workspaceId, subdomain, db, auth, chat };
}
