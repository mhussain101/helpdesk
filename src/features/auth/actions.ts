"use server";

import { isAPIError } from "better-auth/api";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { getAuth } from "@/lib/auth";
import { unverifiedUserId } from "./current-user";
import { requestPasswordReset, resetPassword } from "./password-reset";
import { signUpOwner, type FieldErrors } from "./sign-up";
import { resendVerificationEmail, type ResendStatus } from "./verification-email";
import { PENDING_COOKIE } from "./verification";

export type SignUpState = { fieldErrors: FieldErrors; values: { email: string; workspaceName: string } };

export async function signUpAction(_prev: SignUpState, formData: FormData): Promise<SignUpState> {
  const values = {
    email: String(formData.get("email") ?? ""),
    workspaceName: String(formData.get("workspaceName") ?? ""),
  };
  const result = await signUpOwner(
    { auth: await getAuth(), db: await getDb(), headers: await headers() },
    { ...values, password: String(formData.get("password") ?? "") },
  );
  if (!result.ok) return { fieldErrors: result.fieldErrors, values };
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

export type SignInState = { error: string | null; email: string };

export async function signInAction(_prev: SignInState, formData: FormData): Promise<SignInState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  if (!email || !password) return { error: "Enter your email and password", email };
  let verified: boolean;
  try {
    const auth = await getAuth();
    const result = await auth.api.signInEmail({ body: { email, password }, headers: await headers() });
    verified = result.user.emailVerified;
  } catch (error) {
    if (isAPIError(error)) return { error: "Email or password is wrong", email };
    throw error;
  }
  // The password was right, so a session is open. Until verified it reaches only the holding page.
  redirect(verified ? "/inbox" : `/check-email?email=${encodeURIComponent(email)}`);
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
  const userId = await unverifiedUserId();
  // Verified meanwhile, or signed out in another tab: the inbox sends them where they now belong.
  if (!userId) redirect("/inbox");
  const result = await resendVerificationEmail({ auth: await getAuth(), db: await getDb() }, userId);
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
