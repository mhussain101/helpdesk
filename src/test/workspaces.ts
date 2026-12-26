// For tests: workspaces with their own database and staff logins (#215), without a mail to read or a page to click.
import type { Db } from "@/db/client";
import { verifiedStaffEmail, workspaceList } from "@/db/schema";
import { user } from "@/db/workspace-schema";
import type { WorkspaceDb, WorkspaceDirectory } from "@/db/workspaces";
import { signUpOwner, type SignUpInput } from "@/features/auth/sign-up";
import { verifyLink } from "@/features/auth/verification";
import { createAuth, createSignUpAuth, type Auth } from "@/lib/auth";
import type { Mailer } from "@/lib/mailer";
import { FIRST_REGION } from "@/lib/regions";

type Staff = Pick<typeof user.$inferInsert, "id" | "email" | "name"> & Partial<typeof user.$inferInsert>;

/** A workspace as a finished sign-up leaves it, with these staff: "owner" unless their role says otherwise. Returns its database. */
export async function makeWorkspace(
  { accounts, workspaces }: { accounts: Db; workspaces: WorkspaceDirectory },
  { id, name, slug, timezone = null, dataRegion = FIRST_REGION }: { id: string; name: string; slug: string; timezone?: string | null; dataRegion?: string },
  staff: Staff[] = [],
): Promise<WorkspaceDb> {
  await accounts.insert(workspaceList).values({ id, name, slug, timezone, dataRegion });
  await workspaces.provision(id, async (db, tx) => {
    for (const person of staff) {
      await db.insert(user).values({ role: "owner", emailVerified: true, ...person });
      await tx.insert(verifiedStaffEmail).values({ email: person.email, workspaceId: id });
    }
  });
  return workspaces.open(id);
}

export type VerifiedOwner = { userId: string; workspaceId: string; subdomain: string; db: WorkspaceDb; auth: Auth };

/**
 * Signs up and opens the emailed link in another browser, so nobody is signed in. db and auth: the new workspace's own.
 * Every email goes to mailer, the sign-up's too.
 */
export async function verifiedOwner(
  { accounts, workspaces, mailer }: { accounts: Db; workspaces: WorkspaceDirectory; mailer: Mailer },
  { email, ...values }: { email: string } & Partial<SignUpInput>,
): Promise<VerifiedOwner> {
  let token: string | undefined;
  const reading: Mailer = {
    send(mail) {
      token = mail.text.match(/verify-email\?token=(\S+)/)?.[1] ?? token;
      return mailer.send(mail);
    },
  };
  const signedUp = await signUpOwner(
    { auth: createSignUpAuth(accounts, { mailer: reading, nextjs: false }), db: accounts, mailer: reading },
    { email, password: "correct-horse-1", workspaceName: "Acme", workspaceAddress: email.split("@")[0], timezone: "Europe/London", dataRegion: FIRST_REGION, ...values },
  );
  if (!signedUp.ok) throw new Error(`Sign-up refused: ${JSON.stringify(signedUp.fieldErrors)}`);
  const verified = await verifyLink({ db: accounts, workspaces }, { token: decodeURIComponent(token ?? "") });
  if (verified.status !== "verified") throw new Error(`Not verified: ${verified.status}`);
  const { userId, workspaceId, workspaceSlug: subdomain } = signedUp;
  const db = await workspaces.open(workspaceId);
  return { userId, workspaceId, subdomain, db, auth: createAuth(db, { accounts, workspaceId, mailer, nextjs: false }) };
}
