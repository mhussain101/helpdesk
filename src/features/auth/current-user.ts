import "server-only";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import { user as staffLogin } from "@/db/workspace-schema";
import { getOnboarding, onboardingPath } from "@/features/onboarding/onboarding";
import { staffWorkspaceHere } from "@/features/workspaces/staff-workspace";
import type { OpenWorkspace } from "@/features/workspaces/workspaces";
import { getSignUpAuth, getStaffAuth } from "@/lib/auth";
import { signInPath } from "./after-sign-in";
import { changeEmailOffer, holdingPageEmail, type ChangeEmailOffer, type HoldingPagePerson } from "./change-email";
import { getResendStatus, type ResendStatus } from "./verification-email";
import { PENDING_COOKIE, holdingPageView, pendingUser, type HoldingPageView } from "./verification";

/** A signed-in staff member of the workspace at this subdomain, with the name they gave in onboarding (#77). */
export type CurrentUser = {
  id: string;
  email: string;
  role: string;
  firstName: string | null;
  surname: string | null;
  workspace: OpenWorkspace;
};

/** Who is signed in at this subdomain, from its workspace's own database (#215). Null if nobody is, and on the root site. */
async function signedInStaff() {
  const workspace = await staffWorkspaceHere();
  if (!workspace) return null;
  const session = await (await getStaffAuth(workspace)).api.getSession({ headers: await headers() });
  if (!session) return null;
  const { id, email, role, firstName, surname, onboardedAt } = staffLogin;
  const [staff] = await workspace.db
    .select({ id, email, role, firstName, surname, onboardedAt })
    .from(staffLogin)
    .where(eq(staffLogin.id, session.user.id));
  return staff ? { ...staff, workspace } : null;
}

/**
 * The signed-in staff member and their workspace, or a redirect: to sign-in, to the holding page while a sign-up in this
 * browser isn't verified, or to their first unfinished onboarding step (#77) until onboarding is finished. ticketId: the
 * ticket the page is for, if any, which signing in then leads on to (#154).
 */
export async function requireUser(ticketId?: string): Promise<CurrentUser> {
  const { onboardedAt, ...user } = await requireStaff(ticketId);
  if (!onboardedAt) {
    const { next } = await getOnboarding(user.workspace.db, user.id);
    // next is null only if onboarding finished meanwhile, in another tab.
    if (next) redirect(onboardingPath(next));
  }
  return user;
}

/** As requireUser, but open to someone still onboarding: for the onboarding pages themselves. */
export async function requireVerifiedUser(): Promise<CurrentUser> {
  return requireStaff();
}

async function requireStaff(ticketId?: string) {
  // Read the request first: that marks the page as per-request, so the build never opens a database.
  await connection();
  const staff = await signedInStaff();
  if (staff) return staff;
  // Signed up in this browser, or signed in, but not verified yet: the holding page, not the sign-in form.
  const waiting = await holdingPagePerson();
  redirect(waiting ? `/check-email?email=${encodeURIComponent(waiting.email)}` : signInPath(ticketId));
}

/** Whether this request is from a signed-in staff member of the workspace at this subdomain (#141). */
export async function isStaffHere(): Promise<boolean> {
  await connection();
  return (await signedInStaff()) !== null;
}

/** What the "Check your email" page shows for this request. */
export async function holdingPageForRequest(emailParam: string | undefined): Promise<HoldingPageView> {
  await connection();
  if (await signedInStaff()) return { redirect: "/inbox" };
  return holdingPageView({ waitingEmail: (await holdingPagePerson())?.email ?? null, emailParam });
}

/**
 * The person on the holding page who may ask for the email again or change the address: signed in but unverified,
 * or the browser that signed up (existingAccount when it signed up with an email that already had an unfinished
 * sign-up). email: the address the page shows, which their sign-up may have changed to (#42). Null for anyone else, who
 * must sign in first.
 */
export async function holdingPagePerson(): Promise<(HoldingPagePerson & { email: string }) | null> {
  await connection();
  const session = await (await getSignUpAuth()).api.getSession({ headers: await headers() });
  const db = await getDb();
  if (session) return { userId: session.user.id, existingAccount: false, email: await holdingPageEmail(db, session.user.id) };
  const pending = await pendingUser(db, (await cookies()).get(PENDING_COOKIE)?.value);
  return pending
    ? { userId: pending.id, existingAccount: pending.existingAccount, keptFormId: pending.keptFormId, email: pending.email }
    : null;
}

/** Signs this browser out: of the workspace at this subdomain, and of an unfinished sign-up's restricted session. */
export async function signOutHere(): Promise<void> {
  const requestHeaders = await headers();
  const workspace = await staffWorkspaceHere();
  if (workspace) await (await getStaffAuth(workspace)).api.signOut({ headers: requestHeaders }).catch(() => undefined);
  await (await getSignUpAuth()).api.signOut({ headers: requestHeaders }).catch(() => undefined);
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
