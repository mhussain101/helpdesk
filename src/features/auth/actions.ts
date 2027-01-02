"use server";

import { refresh } from "next/cache";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { getMainDb, getRegionDb } from "@/db/client";
import { getStaffAuth } from "@/lib/auth";
import { requestIp } from "@/lib/auth-parts";
import { afterSignIn, ticketAsked } from "./after-sign-in";
import { requestPasswordReset, resetPassword } from "./password-reset";
import { liveChatNowMail } from "@/features/chatnow-email/live";
import { emailBouncedForRequest, signOutHere, waitingSignUp } from "./current-user";
import { signIn } from "./sign-in";
import { changeEmail, resendFromHoldingPage } from "./change-email";
import { signUpOwner, type FieldErrors } from "./sign-up";
import { sendSubdomainReminder } from "./subdomain-reminder";
import { TAKEN, checkAddress } from "./workspace-address";
import type { ResendStatus } from "./verification-email";
import { SIGNING_UP_BROWSER_MS } from "./unfinished-sign-ups";
import { PENDING_COOKIE } from "./verification";
import { currentSite, helpdeskExists, NO_HELPDESK } from "@/features/tenancy/current-site";
import { at, isFree } from "@/db/workspace-list";
import { openSignIn } from "@/features/tenancy/open-sign-in";
import { PREVIEW_WORKSPACE_COOKIE } from "@/features/tenancy/site";
import { staffWorkspaceHere } from "@/features/workspaces/staff-workspace";

export type SignUpState = {
  fieldErrors: FieldErrors;
  values: { email: string; workspaceName: string; workspaceAddress: string; timezone: string; dataRegion: string };
};

export async function signUpAction(_prev: SignUpState, formData: FormData): Promise<SignUpState> {
  const values = {
    email: String(formData.get("email") ?? ""),
    workspaceName: String(formData.get("workspaceName") ?? ""),
    workspaceAddress: String(formData.get("workspaceAddress") ?? ""),
    timezone: String(formData.get("timezone") ?? ""),
    dataRegion: String(formData.get("dataRegion") ?? ""),
  };
  const result = await signUpOwner(
    { regionDbs: getRegionDb, main: await getMainDb(), chatNow: liveChatNowMail() },
    { ...values, password: String(formData.get("password") ?? "") },
  );
  if (!result.ok) return { fieldErrors: result.fieldErrors, values };
  return toHoldingPage(result);
}

/** Remembers this browser, so the emailed link can sign it straight in. Only its data region and a random secret go in the cookie. */
async function toHoldingPage({ email, pendingCookie }: { email: string; pendingCookie: string }): Promise<never> {
  (await cookies()).set(PENDING_COOKIE, pendingCookie, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: SIGNING_UP_BROWSER_MS / 1000,
    path: "/",
  });
  redirect(`/check-email?email=${encodeURIComponent(email)}`);
}

/** The sign-up form's live check of the workspace address: why it can't be used, or null if it's free. */
export async function checkAddressAction(address: string): Promise<{ error: string | null }> {
  const problem = checkAddress(address);
  if (problem) return { error: problem };
  return { error: (await isFree(await getMainDb(), address)) ? null : TAKEN };
}

/**
 * fieldErrors: at most one, under the first field that needs a change. goTo: the page to open, once signed in. The form
 * opens it, as a redirect from here isn't enough (#420).
 */
export type SignInState = { fieldErrors: { email?: string; password?: string }; locked?: boolean; tooManyTries?: boolean; email: string; goTo?: string };

export async function signInAction(_prev: SignInState, formData: FormData): Promise<SignInState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  const ticket = ticketAsked(formData.get("ticket"));
  if (!email || !password) return { fieldErrors: { [email ? "password" : "email"]: "Enter your email and password" }, email };
  // Only this workspace's own staff, at its subdomain (#78).
  const site = await currentSite();
  if (site.kind !== "workspace") redirect("/sign-in");
  // The workspace moved while this page was open (#152): on to its sign-in page, rather than a wrong password.
  const main = await getMainDb();
  const found = await at(main, site.subdomain);
  if (found?.movedFrom) return openSignIn(found.workspace.subdomain, { email, ...(ticket && { ticket }) });
  const workspace = await staffWorkspaceHere();
  const staffAuth = workspace && (await getStaffAuth(workspace));
  const result = await signIn(
    { regionDbs: getRegionDb, main, staffAuth, subdomain: site.subdomain, headers: await headers() },
    { email, password },
  );
  if (!result.ok) {
    // Locked (#11): the form says so and offers a password reset.
    if (result.error === "locked") return { fieldErrors: {}, locked: true, email };
    // Too many failures from this IP (#12).
    if (result.error === "too-many") return { fieldErrors: {}, tooManyTries: true, email };
    return { fieldErrors: { password: "Email or password is wrong" }, email };
  }
  if (!result.verified) return toHoldingPage({ email, pendingCookie: result.pendingCookie });
  return { fieldErrors: {}, email, goTo: afterSignIn(ticket) };
}

export type ChooseSubdomainState = { subdomain: string; error?: string };

/** "Sign in" on the root site (#78): on to the subdomain's sign-in page, with an email or a ticket known from a link kept. */
export async function chooseSubdomainAction(_prev: ChooseSubdomainState, formData: FormData): Promise<ChooseSubdomainState> {
  const subdomain = String(formData.get("subdomain") ?? "").trim().toLowerCase();
  const email = String(formData.get("email") ?? "").trim();
  if (!(await helpdeskExists(await getMainDb(), subdomain))) return { subdomain, error: NO_HELPDESK };
  const ticket = ticketAsked(formData.get("ticket"));
  return openSignIn(subdomain, { ...(email && { email }), ...(ticket && { ticket }) });
}

/** On a preview: forget the remembered workspace, to choose another. Signs out of it too. */
export async function forgetPreviewWorkspaceAction(): Promise<void> {
  await signOutHere();
  (await cookies()).delete(PREVIEW_WORKSPACE_COOKIE);
  redirect("/sign-in");
}

export async function signOutAction(): Promise<void> {
  await signOutHere();
  redirect("/sign-in");
}

/**
 * What the holding page's "Send the email again" shows. until is an ISO time: when the button enables again.
 * tooManyTries: refused by the per-IP limit (#45).
 */
export type ResendState = { state: ResendStatus["state"]; until?: string; sent?: boolean; tooManyTries?: boolean };

/** The holding page's dependencies in its sign-up's data region, with the client's IP address for the per-IP limit (#45). */
async function holdingPageDeps({ region }: { region: string }) {
  return { db: await getRegionDb(region), region, chatNow: liveChatNowMail(), ip: requestIp(await headers()) };
}

export async function resendVerificationAction(): Promise<ResendState> {
  const signUp = await waitingSignUp();
  // Verified meanwhile, or signed out in another tab: the inbox sends them where they now belong.
  if (!signUp) redirect("/inbox");
  // To the address the page shows, under that address's wait and limit.
  const result = await resendFromHoldingPage(await holdingPageDeps(signUp), signUp.id);
  switch (result.status) {
    case "verified":
      redirect("/inbox");
    case "sent":
      // The page stops saying that the last one bounced, and watches for news of this one (#274).
      refresh();
      return { state: "wait", until: result.until.toISOString(), sent: true };
    case "wait":
      return { state: "wait", until: result.until.toISOString() };
    case "limit":
      return { state: "limit" };
    case "too-many":
      return { state: "ready", tooManyTries: true };
  }
}

/** For the open holding page, which asks now and then: whether its email has bounced (#274). */
export async function emailBouncedAction(): Promise<boolean> {
  return emailBouncedForRequest();
}

export type ChangeEmailState = { email: string; error?: string; tooManyTries?: boolean };

/** The change-email page (#42). On success, back to the holding page, which shows the new address. */
export async function changeEmailAction(_prev: ChangeEmailState, formData: FormData): Promise<ChangeEmailState> {
  const email = String(formData.get("email") ?? "");
  const signUp = await waitingSignUp();
  // Signed out meanwhile: the holding page sends them to sign in. Verified: on to the inbox.
  if (!signUp) redirect("/check-email");
  const result = await changeEmail(await holdingPageDeps(signUp), signUp.id, { email });
  if (result.ok) redirect(`/check-email?email=${encodeURIComponent(result.email)}`);
  // Too many presses from this IP (#45): the form says so and keeps what was typed.
  if ("reason" in result && result.reason === "too-many") return { email, tooManyTries: true };
  // Out of changes (another tab used the last), or not offered: the holding page says what's left.
  if ("reason" in result) redirect("/check-email");
  return { email, error: result.fieldErrors.email };
}

/** tooManyTries: refused by the per-IP limit (#555). */
export type ForgotPasswordState = { sent: boolean; email: string; error?: string; tooManyTries?: boolean };

export async function forgotPasswordAction(_prev: ForgotPasswordState, formData: FormData): Promise<ForgotPasswordState> {
  const email = String(formData.get("email") ?? "");
  const workspace = await staffWorkspaceHere();
  const result = await requestPasswordReset(
    { workspace: workspace && { auth: await getStaffAuth(workspace), db: workspace.db }, ip: requestIp(await headers()), afterwards: after },
    { email },
  );
  if (result.ok) return { sent: true, email };
  if ("reason" in result) return { sent: false, email, tooManyTries: true };
  return { sent: false, email, error: result.fieldErrors.email };
}

/** "Forgot your subdomain?" (#79). answered: the page's one answer, whoever the email belongs to. */
export type SubdomainReminderState = { email: string; answered?: boolean; error?: string; tooManyTries?: boolean };

export async function subdomainReminderAction(_prev: SubdomainReminderState, formData: FormData): Promise<SubdomainReminderState> {
  const email = String(formData.get("email") ?? "");
  const result = await sendSubdomainReminder(
    { regionDbs: getRegionDb, main: await getMainDb(), chatNow: liveChatNowMail(), ip: requestIp(await headers()) },
    { email },
  );
  if (result.ok) return { email, answered: true };
  if ("reason" in result) return { email, tooManyTries: true };
  return { email, error: result.fieldErrors.email };
}

export type ResetPasswordState = { error?: string };

export async function resetPasswordAction(_prev: ResetPasswordState, formData: FormData): Promise<ResetPasswordState> {
  const workspace = await staffWorkspaceHere();
  if (!workspace) redirect("/reset-password?error=invalid-link");
  const result = await resetPassword(
    { auth: await getStaffAuth(workspace), db: workspace.db, headers: await headers() },
    { token: String(formData.get("token") ?? ""), password: String(formData.get("password") ?? "") },
  );
  if (!result.ok) {
    if ("reason" in result) redirect("/reset-password?error=invalid-link");
    return { error: result.fieldErrors.password };
  }
  // Signed in.
  redirect("/inbox");
}
