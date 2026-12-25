// A signed-in person's own password, asked again before something that matters (#152: changing the subdomain). A wrong one
// counts as a wrong sign-in does (owner, 25 Dec 2026): towards the 5 in a row that lock the account (#11), with a
// "Wrong password" line in "Your recent sign-ins", so an unlocked computer can't be used to guess it. The person stays
// signed in either way.
import { and, eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import { account } from "@/db/schema";
import { staffLink } from "@/features/tenancy/links";
import { requestIp, type Auth } from "@/lib/auth";
import type { Mailer } from "@/lib/mailer";
import { clearWrongPasswords, countWrongPassword, isLocked } from "./lockout";
import { recordFailedSignIn } from "./sign-in-audit";

/** headers: the request's, for the line in "Your recent sign-ins". */
export type ConfirmPasswordDeps = { auth: Auth; db: Db; mailer: Mailer; headers?: Headers };

export async function confirmPassword(
  { auth, db, mailer, headers }: ConfirmPasswordDeps,
  person: { id: string; email: string },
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
    ipAddress: headers ? requestIp(auth, headers) : null,
    userAgent: headers?.get("user-agent") || null,
  });
  const resetPageLink = await staffLink(db, { userId: person.id }, "/forgot-password");
  return (await countWrongPassword({ db, mailer, resetPageLink }, person.email)) ? "locked" : "wrong";
}
