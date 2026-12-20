import "server-only";
import { eq } from "drizzle-orm";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { getDb } from "@/db/client";
import { member, organization } from "@/db/schema";
import { getAuth } from "@/lib/auth";
import { getResendStatus, type ResendStatus } from "./verification-email";
import { PENDING_COOKIE, holdingPageFor, holdingPageView, pendingEmail, pendingUser, type HoldingPageView } from "./verification";

export type CurrentUser = {
  id: string;
  email: string;
  workspace: { id: string; name: string; slug: string; role: string } | null;
};

/** The signed-in user and their workspace, or a redirect to sign-in. */
export async function requireUser(): Promise<CurrentUser> {
  // Read the request first: that marks the page as per-request, so the build never opens a database.
  await connection();
  const requestHeaders = await headers();
  const auth = await getAuth();
  const session = await auth.api.getSession({ headers: requestHeaders });
  const db = await getDb();
  if (!session) {
    // Signed up in this browser but not verified yet: the holding page, not the sign-in form.
    const email = await pendingEmail(db, (await cookies()).get(PENDING_COOKIE)?.value);
    redirect(email ? `/check-email?email=${encodeURIComponent(email)}` : "/sign-in");
  }

  // Signed in but not verified: a restricted session that reaches only the holding page.
  const holdingPage = holdingPageFor(session.user);
  if (holdingPage) redirect(holdingPage);

  const [workspace] = await db
    .select({ id: organization.id, name: organization.name, slug: organization.slug, role: member.role })
    .from(member)
    .innerJoin(organization, eq(member.organizationId, organization.id))
    .where(eq(member.userId, session.user.id))
    .limit(1);

  return { id: session.user.id, email: session.user.email, workspace: workspace ?? null };
}

/** What the "Check your email" page shows for this request. */
export async function holdingPageForRequest(emailParam: string | undefined): Promise<HoldingPageView> {
  await connection();
  const auth = await getAuth();
  const session = await auth.api.getSession({ headers: await headers() });
  const db = await getDb();
  return holdingPageView({
    user: session?.user ?? null,
    pendingEmail: session ? null : await pendingEmail(db, (await cookies()).get(PENDING_COOKIE)?.value),
    emailParam,
  });
}

/**
 * The person on the holding page who may ask for the email again: signed in but unverified, or the browser that
 * signed up (existingAccount when it signed up with an email that already had an account). Null for anyone else,
 * who must sign in first.
 */
export async function holdingPagePerson(): Promise<{ userId: string; existingAccount: boolean } | null> {
  await connection();
  const auth = await getAuth();
  const session = await auth.api.getSession({ headers: await headers() });
  if (session) return session.user.emailVerified ? null : { userId: session.user.id, existingAccount: false };
  const pending = await pendingUser(await getDb(), (await cookies()).get(PENDING_COOKIE)?.value);
  return pending ? { userId: pending.id, existingAccount: pending.existingAccount } : null;
}

/** Whether "Send the email again" is available to this request, or null when it isn't offered. */
export async function resendStatusForRequest(): Promise<ResendStatus | null> {
  const person = await holdingPagePerson();
  return person ? getResendStatus(await getDb(), person.userId) : null;
}
