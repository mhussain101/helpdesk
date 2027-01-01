// A signed-in person's own password, asked again before something that matters (#152: changing the subdomain). A wrong one
// counts as a wrong sign-in does (owner, 25 Dec 2026): towards the 5 in a row that lock the account (#11), with a
// "Wrong password" line in "Your recent sign-ins", so an unlocked computer can't be used to guess it. The person stays
// signed in either way.
import { and, eq } from "drizzle-orm";
import type { MainDb, RegionDbs } from "@/db/client";
import { account } from "@/db/workspace-schema";
import type { WorkspaceDb } from "@/db/workspaces";
import { workspaceLink } from "@/features/tenancy/links";
import type { Auth } from "@/lib/auth";
import { requestIp } from "@/lib/auth-parts";
import type { Mailer } from "@/lib/mailer";
import { clearWrongPasswords, countWrongPassword, isLocked } from "./lockout";
import { recordFailedSignIn } from "./sign-in-audit";

/** auth: the workspace's own. region: its data region, for the lock email. regionDbs: for counting that one (#287). main: the main database, for the subdomain of the day. headers: the request's, for the line in "Your recent sign-ins". */
export type ConfirmPasswordDeps = { auth: Auth; region: string; regionDbs: RegionDbs; main: MainDb; mailer: Mailer; headers?: Headers };

export async function confirmPassword(
  { auth, region, regionDbs, main, mailer, headers }: ConfirmPasswordDeps,
  { staff: person, workspace, db }: { staff: { id: string; email: string }; workspace: { id: string }; db: WorkspaceDb },
  password: string,
): Promise<"right" | "wrong" | "locked"> {
  if (await isLocked(db, person.email)) return "locked";
  const [found] = await db
    .select({ hash: account.password })
    .from(account)
    .where(and(eq(account.userId, person.id), eq(account.providerId, "credential")));
  if (found?.hash && (await (await auth.$context).password.verify({ hash: found.hash, password }))) {
    await clearWrongPasswords(db, { userId: person.id });
    return "right";
  }
  await recordFailedSignIn(db, {
    email: person.email,
    event: "wrong-password",
    ipAddress: headers ? requestIp(headers) : null,
    userAgent: headers?.get("user-agent") || null,
  });
  const resetPageLink = await workspaceLink(main, workspace.id, "/forgot-password");
  return (await countWrongPassword({ db, regionDbs, workspace: { id: workspace.id, region }, mailer, resetPageLink }, person.email)) ? "locked" : "wrong";
}
