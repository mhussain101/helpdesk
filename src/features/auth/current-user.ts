import "server-only";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import { user as userTable } from "@/db/schema";
import { getOnboarding, isOnboarded, onboardingPath } from "@/features/onboarding/onboarding";
import { getWorkspaceDirectory } from "@/features/workspaces/directory";
import { userWorkspace, type UserWorkspace } from "@/features/workspaces/workspaces";
import { currentSite } from "@/features/tenancy/current-site";
import { deployment, workspaceOrigin } from "@/features/tenancy/site";
import { getAuth } from "@/lib/auth";
import { signInPath } from "./after-sign-in";
import { changeEmailOffer, holdingPageEmail, type ChangeEmailOffer, type HoldingPagePerson } from "./change-email";
import { getResendStatus, type ResendStatus } from "./verification-email";
import { PENDING_COOKIE, holdingPageFor, holdingPageView, pendingEmail, pendingUser, type HoldingPageView } from "./verification";

export type CurrentUser = {
  id: string;
  email: string;
  workspace: UserWorkspace | null;
};

/** A signed-in person who has finished onboarding, with the name they gave there (#77), for the app frame (#80). */
export type AppUser = CurrentUser & { firstName: string | null; surname: string | null };

/**
 * The signed-in user and their workspace, or a redirect: to sign-in, to the holding page until the email is verified,
 * or to their first unfinished onboarding step (#77) until onboarding is finished. ticketId: the ticket the page is for,
 * if any, which signing in then leads on to (#154).
 */
export async function requireUser(ticketId?: string): Promise<AppUser> {
  const user = await requireVerifiedUser(ticketId);
  const db = await getDb();
  if (!(await isOnboarded(db, user.id))) {
    const { next } = await getOnboarding({ db, workspaces: await getWorkspaceDirectory() }, user.id);
    // next is null only if onboarding finished meanwhile, in another tab.
    if (next) redirect(onboardingPath(next));
  }
  const [names] = await db
    .select({ firstName: userTable.firstName, surname: userTable.surname })
    .from(userTable)
    .where(eq(userTable.id, user.id));
  return { ...user, firstName: names?.firstName ?? null, surname: names?.surname ?? null };
}

/**
 * As requireUser, but open to someone still onboarding: for the onboarding pages themselves. Also checks the person
 * belongs to the workspace at this subdomain (#78).
 */
export async function requireVerifiedUser(ticketId?: string): Promise<CurrentUser> {
  // Read the request first: that marks the page as per-request, so the build never opens a database.
  await connection();
  const requestHeaders = await headers();
  const auth = await getAuth();
  const session = await auth.api.getSession({ headers: requestHeaders });
  const db = await getDb();
  if (!session) {
    // Signed up in this browser but not verified yet: the holding page, not the sign-in form.
    const email = await pendingEmail(db, (await cookies()).get(PENDING_COOKIE)?.value);
    redirect(email ? `/check-email?email=${encodeURIComponent(email)}` : signInPath(ticketId));
  }

  // Signed in but not verified: a restricted session that reaches only the holding page.
  const holdingPage = holdingPageFor(session.user);
  if (holdingPage) redirect(holdingPage);

  // The app is at the person's own subdomain (#78). On the root site, or at another workspace's subdomain, they are
  // not signed in: the root site sends them to their own subdomain, which asks them to sign in there.
  const workspace = await userWorkspace(db, session.user.id);
  const site = await currentSite();
  // A preview is all one address: there the root site means no remembered workspace, so sign in again.
  const here = deployment();
  if (site.kind === "root") redirect(workspace && !here.preview ? `${workspaceOrigin(workspace.slug, here)}/inbox` : signInPath(ticketId));
  if (workspace?.slug !== site.subdomain) redirect(signInPath(ticketId));
  return { id: session.user.id, email: session.user.email, workspace };
}

/** Whether this request is from a signed-in, verified staff member of the workspace at this subdomain (#141). */
export async function isStaffHere(): Promise<boolean> {
  await connection();
  const session = await (await getAuth()).api.getSession({ headers: await headers() });
  if (!session?.user.emailVerified) return false;
  const [site, workspace] = await Promise.all([currentSite(), userWorkspace(await getDb(), session.user.id)]);
  return site.kind === "workspace" && workspace?.slug === site.subdomain;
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
