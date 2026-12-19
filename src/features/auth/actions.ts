"use server";

import { APIError } from "better-auth/api";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { getAuth } from "@/lib/auth";
import { signUpOwner, type FieldErrors } from "./sign-up";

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
  redirect("/inbox");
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
    if (error instanceof APIError) return { error: "Email or password is wrong", email };
    throw error;
  }
  redirect("/inbox");
}

export async function signOutAction(): Promise<void> {
  const auth = await getAuth();
  await auth.api.signOut({ headers: await headers() });
  redirect("/sign-in");
}
