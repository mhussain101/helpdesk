import "server-only";
import { eq } from "drizzle-orm";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { getDb } from "@/db/client";
import { member, organization } from "@/db/schema";
import { getAuth } from "@/lib/auth";
import { changeEmailOffer, holdingPageEmail, type ChangeEmailOffer, type HoldingPagePerson } from "./change-email";
import { getResendStatus, type ResendStatus } from "./verification-email";
import { PENDING_COOKIE, holdingPageFor, holdingPageView, pendingEmail, pendingUser, type HoldingPageView } from "./verification";

export type CurrentUser = {
  id: string;
  email: string;
  workspace: { id: string; name: string; slug: string; role: string; timezone: string | null } | null;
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
    .select({
      id: organization.id,
      name: organization.name,
      slug: organization.slug,
      role: member.role,
      timezone: organization.timezone,
    })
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
  // A signed-in person sees the address their sign-up last changed to (#42).
  const signedIn = session && {
    email: session.user.emailVerified ? session.user.email : await holdingPageEmail(db, session.user.id),
    emailVerified: session.user.emailVerified,
  };
  return holdingPageView({
    user: signedIn || null,
    pendingEmail: session ? null : await pendingEmail(db, (await cookies()).get(PENDING_COOKIE)?.value),
    emailParam,
  });
}

/**
 * The person on the holding page who may ask for the email again or change the address: signed in but unverified,
 * or the browser that signed up (existingAccount when it signed up with an email that already had an account).
 * email: the address the page shows. Null for anyone else, who must sign in first.
 */
export async function holdingPagePerson(): Promise<(HoldingPagePerson & { email: string }) | null> {
  await connection();
  const auth = await getAuth();
  const session = await auth.api.getSession({ headers: await headers() });
  const db = await getDb();
  if (session) {
    if (session.user.emailVerified) return null;
    return { userId: session.user.id, existingAccount: false, email: await holdingPageEmail(db, session.user.id) };
  }
  const pending = await pendingUser(db, (await cookies()).get(PENDING_COOKIE)?.value);
  return pending
    ? { userId: pending.id, existingAccount: pending.existingAccount, keptFormId: pending.keptFormId, email: pending.email }
    : null;
}

/** Whether "Send the email again" is available to this request, or null when it isn't offered. */
export async function resendStatusForRequest(): Promise<ResendStatus | null> {
  const person = await holdingPagePerson();
  return person ? getResendStatus(await getDb(), person.email) : null;
}

/** Whether this request is offered "Change email address" (#42). */
export async function changeEmailOfferForRequest(): Promise<ChangeEmailOffer> {
  return changeEmailOffer(await getDb(), await holdingPagePerson());
}
