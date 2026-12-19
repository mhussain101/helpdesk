"use server";

import { APIError } from "better-auth/api";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { getAuth } from "@/lib/auth";
import { signUpOwner, type FieldErrors } from "./sign-up";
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
  try {
    const auth = await getAuth();
    await auth.api.signInEmail({ body: { email, password }, headers: await headers() });
  } catch (error) {
    // Better Auth checks the password before it checks verification, so this person knows the password.
    if (error instanceof APIError && error.body?.code === "EMAIL_NOT_VERIFIED") {
      redirect(`/check-email?email=${encodeURIComponent(email)}`);
    }
    if (error instanceof APIError) return { error: "Email or password is wrong", email };
    throw error;
  }
  redirect("/inbox");
}

export async function signOutAction(): Promise<void> {
  const auth = await getAuth();
  await auth.api.signOut({ headers: await headers() }).catch(() => undefined);
  (await cookies()).delete(PENDING_COOKIE);
  redirect("/sign-in");
}
