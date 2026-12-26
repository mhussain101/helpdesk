"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { getAuth, requestIp } from "@/lib/auth";
import { afterSignIn, ticketAsked } from "./after-sign-in";
import { requestPasswordReset, resetPassword } from "./password-reset";
import { createMailer } from "@/lib/mailer";
import { holdingPagePerson } from "./current-user";
import { signIn } from "./sign-in";
import { changeEmail, resendFromHoldingPage } from "./change-email";
import { addressAvailability } from "./address-availability";
import { signUpOwner, type FieldErrors } from "./sign-up";
import { sendSubdomainReminder } from "./subdomain-reminder";
import { TAKEN, checkAddress } from "./workspace-address";
import type { ResendStatus } from "./verification-email";
import { PENDING_COOKIE } from "./verification";
import { currentSite, helpdeskExists, NO_HELPDESK } from "@/features/tenancy/current-site";
import { helpdeskAt } from "@/features/tenancy/old-subdomains";
import { openSignIn } from "@/features/tenancy/open-sign-in";
import { PREVIEW_WORKSPACE_COOKIE } from "@/features/tenancy/site";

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
    { auth: await getAuth(), db: await getDb(), mailer: createMailer(), headers: await headers() },
    { ...values, password: String(formData.get("password") ?? "") },
  );
  if (!result.ok) return { fieldErrors: result.fieldErrors, values };
  // The same for an email that already had an account (#6): nothing here may tell the two apart.
  // Remember this browser, so the emailed link can sign it straight in. Only a random secret goes in the cookie.
  (await cookies()).set(PENDING_COOKIE, result.pendingSecret, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 24 * 60 * 60,
    path: "/",
  });
  redirect(`/check-email?email=${encodeURIComponent(result.email)}`);
}

/** The sign-up form's live check of the workspace address: why it can't be used, or null if it's free. */
export async function checkAddressAction(address: string): Promise<{ error: string | null }> {
  const problem = checkAddress(address);
  if (problem) return { error: problem };
  return { error: (await addressAvailability(await getDb(), address)) === "taken" ? TAKEN : null };
}

export type SignInState = { error: string | null; locked?: boolean; tooManyTries?: boolean; email: string };

export async function signInAction(_prev: SignInState, formData: FormData): Promise<SignInState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  const ticket = ticketAsked(formData.get("ticket"));
  if (!email || !password) return { error: "Enter your email and password", email };
  // Only this workspace's own staff, at its subdomain (#78).
  const site = await currentSite();
  if (site.kind !== "workspace") redirect("/sign-in");
  // The workspace moved while this page was open (#152): on to its sign-in page, rather than a wrong password.
  const current = await helpdeskAt(await getDb(), site.subdomain);
  if (current && current !== site.subdomain) return openSignIn(current, { email, ...(ticket && { ticket }) });
  const result = await signIn({ auth: await getAuth(), headers: await headers(), db: await getDb(), subdomain: site.subdomain }, { email, password });
  if (!result.ok) {
    // Locked (#11): the form says so and offers a password reset.
    if (result.error === "locked") return { error: null, locked: true, email };
    // Too many failures from this IP (#12).
    if (result.error === "too-many") return { error: null, tooManyTries: true, email };
    return { error: "Email or password is wrong", email };
  }
  // The password was right, so a session is open. Until verified it reaches only the holding page.
  redirect(result.verified ? afterSignIn(ticket) : `/check-email?email=${encodeURIComponent(email)}`);
}

export type ChooseSubdomainState = { subdomain: string; error?: string };

/** "Sign in" on the root site (#78): on to the subdomain's sign-in page, with an email or a ticket known from a link kept. */
export async function chooseSubdomainAction(_prev: ChooseSubdomainState, formData: FormData): Promise<ChooseSubdomainState> {
  const subdomain = String(formData.get("subdomain") ?? "").trim().toLowerCase();
  const email = String(formData.get("email") ?? "").trim();
  if (!(await helpdeskExists(await getDb(), subdomain))) return { subdomain, error: NO_HELPDESK };
  const ticket = ticketAsked(formData.get("ticket"));
  return openSignIn(subdomain, { ...(email && { email }), ...(ticket && { ticket }) });
}

/** On a preview: forget the remembered workspace, to choose another. Signs out of it too. */
export async function forgetPreviewWorkspaceAction(): Promise<void> {
  await (await getAuth()).api.signOut({ headers: await headers() }).catch(() => undefined);
  (await cookies()).delete(PREVIEW_WORKSPACE_COOKIE);
  redirect("/sign-in");
}

export async function signOutAction(): Promise<void> {
  const auth = await getAuth();
  await auth.api.signOut({ headers: await headers() }).catch(() => undefined);
  (await cookies()).delete(PENDING_COOKIE);
  redirect("/sign-in");
}

/**
 * What the holding page's "Send the email again" shows. until is an ISO time: when the button enables again.
 * tooManyTries: refused by the per-IP limit (#45).
 */
export type ResendState = { state: ResendStatus["state"]; until?: string; sent?: boolean; tooManyTries?: boolean };

/** The holding page's dependencies, with the client's IP address for the per-IP limit (#45). */
async function holdingPageDeps() {
  const auth = await getAuth();
  return { auth, db: await getDb(), mailer: createMailer(), ip: requestIp(auth, await headers()) };
}

export async function resendVerificationAction(): Promise<ResendState> {
  const person = await holdingPagePerson();
  // Verified meanwhile, or signed out in another tab: the inbox sends them where they now belong.
  if (!person) redirect("/inbox");
  // To the address the page shows, under that address's wait and limit: "You already have an account" when it has
  // one (#6, #42).
  const result = await resendFromHoldingPage(await holdingPageDeps(), person);
  switch (result.status) {
    case "verified":
      redirect("/inbox");
    case "sent":
      return { state: "wait", until: result.until.toISOString(), sent: true };
    case "wait":
      return { state: "wait", until: result.until.toISOString() };
    case "limit":
      return { state: "limit" };
    case "too-many":
      return { state: "ready", tooManyTries: true };
  }
}

export type ChangeEmailState = { email: string; error?: string; tooManyTries?: boolean };

/** The change-email page (#42). On success, back to the holding page, which shows the new address. */
export async function changeEmailAction(_prev: ChangeEmailState, formData: FormData): Promise<ChangeEmailState> {
  const email = String(formData.get("email") ?? "");
  const person = await holdingPagePerson();
  // Signed out meanwhile: the holding page sends them to sign in. Verified: on to the inbox.
  if (!person) redirect("/check-email");
  const result = await changeEmail(await holdingPageDeps(), person, { email });
  if (result.ok) redirect(`/check-email?email=${encodeURIComponent(result.email)}`);
  // Too many presses from this IP (#45): the form says so and keeps what was typed.
  if ("reason" in result && result.reason === "too-many") return { email, tooManyTries: true };
  // Out of changes (another tab used the last), or not offered: the holding page says what's left.
  if ("reason" in result) redirect("/check-email");
  return { email, error: result.fieldErrors.email };
}

export type ForgotPasswordState = { sent: boolean; email: string; error?: string };

export async function forgotPasswordAction(_prev: ForgotPasswordState, formData: FormData): Promise<ForgotPasswordState> {
  const email = String(formData.get("email") ?? "");
  const result = await requestPasswordReset({ auth: await getAuth() }, { email });
  if (!result.ok) return { sent: false, email, error: result.fieldErrors.email };
  return { sent: true, email };
}

/** "Forgot your subdomain?" (#79). answered: the page's one answer, whoever the email belongs to. */
export type SubdomainReminderState = { email: string; answered?: boolean; error?: string; tooManyTries?: boolean };

export async function subdomainReminderAction(_prev: SubdomainReminderState, formData: FormData): Promise<SubdomainReminderState> {
  const email = String(formData.get("email") ?? "");
  const auth = await getAuth();
  const result = await sendSubdomainReminder(
    { db: await getDb(), mailer: createMailer(), ip: requestIp(auth, await headers()) },
    { email },
  );
  if (result.ok) return { email, answered: true };
  if ("reason" in result) return { email, tooManyTries: true };
  return { email, error: result.fieldErrors.email };
}

export type ResetPasswordState = { error?: string };

export async function resetPasswordAction(_prev: ResetPasswordState, formData: FormData): Promise<ResetPasswordState> {
  const result = await resetPassword(
    { auth: await getAuth(), db: await getDb(), headers: await headers() },
    { token: String(formData.get("token") ?? ""), password: String(formData.get("password") ?? "") },
  );
  if (!result.ok) {
    if ("reason" in result) redirect("/reset-password?error=invalid-link");
    return { error: result.fieldErrors.password };
  }
  // Signed in. Unverified accounts still land on the holding page.
  redirect(result.verified ? "/inbox" : `/check-email?email=${encodeURIComponent(result.email)}`);
}
