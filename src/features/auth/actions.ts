"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { getAuth } from "@/lib/auth";
import { requestPasswordReset, resetPassword } from "./password-reset";
import { createMailer } from "@/lib/mailer";
import { holdingPagePerson } from "./current-user";
import { signIn } from "./sign-in";
import { resendExistingAccountEmail } from "./existing-account";
import { addressAvailability } from "./address-availability";
import { signUpOwner, type FieldErrors } from "./sign-up";
import { TAKEN, checkAddress } from "./workspace-address";
import { resendVerificationEmail, type ResendStatus } from "./verification-email";
import { PENDING_COOKIE } from "./verification";

export type SignUpState = {
  fieldErrors: FieldErrors;
  values: { email: string; workspaceName: string; workspaceAddress: string; timezone: string };
};

export async function signUpAction(_prev: SignUpState, formData: FormData): Promise<SignUpState> {
  const values = {
    email: String(formData.get("email") ?? ""),
    workspaceName: String(formData.get("workspaceName") ?? ""),
    workspaceAddress: String(formData.get("workspaceAddress") ?? ""),
    timezone: String(formData.get("timezone") ?? ""),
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
  if (!email || !password) return { error: "Enter your email and password", email };
  const result = await signIn({ auth: await getAuth(), headers: await headers() }, { email, password });
  if (!result.ok) {
    // Locked (#11): the form says so and offers a password reset.
    if (result.error === "locked") return { error: null, locked: true, email };
    // Too many failures from this IP (#12).
    if (result.error === "too-many") return { error: null, tooManyTries: true, email };
    return { error: "Email or password is wrong", email };
  }
  // The password was right, so a session is open. Until verified it reaches only the holding page.
  redirect(result.verified ? "/inbox" : `/check-email?email=${encodeURIComponent(email)}`);
}

export async function signOutAction(): Promise<void> {
  const auth = await getAuth();
  await auth.api.signOut({ headers: await headers() }).catch(() => undefined);
  (await cookies()).delete(PENDING_COOKIE);
  redirect("/sign-in");
}

/** What the holding page's "Send the email again" shows. until is an ISO time: when the button enables again. */
export type ResendState = { state: ResendStatus["state"]; until?: string; sent?: boolean };

export async function resendVerificationAction(): Promise<ResendState> {
  const person = await holdingPagePerson();
  // Verified meanwhile, or signed out in another tab: the inbox sends them where they now belong.
  if (!person) redirect("/inbox");
  const db = await getDb();
  // Signed up with an email that already had an account: that email again, under the same wait and limit (#6).
  const result = person.existingAccount
    ? await resendExistingAccountEmail({ db, mailer: createMailer() }, person.userId)
    : await resendVerificationEmail({ auth: await getAuth(), db }, person.userId);
  switch (result.status) {
    case "verified":
      redirect("/inbox");
    case "sent":
      return { state: "wait", until: result.until.toISOString(), sent: true };
    case "wait":
      return { state: "wait", until: result.until.toISOString() };
    case "limit":
      return { state: "limit" };
  }
}

export type ForgotPasswordState = { sent: boolean; email: string; error?: string };

export async function forgotPasswordAction(_prev: ForgotPasswordState, formData: FormData): Promise<ForgotPasswordState> {
  const email = String(formData.get("email") ?? "");
  const result = await requestPasswordReset({ auth: await getAuth() }, { email });
  if (!result.ok) return { sent: false, email, error: result.fieldErrors.email };
  return { sent: true, email };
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
