"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { liveSender } from "@/features/customer-email/send-afterwards";
import { deployment } from "@/features/tenancy/site";
import { createBotCheck } from "@/features/web-form/bot-check";
import { requirePublicWorkspace } from "@/features/workspaces/public-workspace";
import { requestIp } from "@/lib/auth-parts";
import { createLeakedPasswords } from "@/lib/leaked-passwords";
import { getCustomerAuth } from "./auth";
import { signOutCustomerHere, WAITING_COOKIE } from "./current-customer";
import { emailSignUpLink, SIGN_UP_LINK_MS, signIn, signUp, type SignUpErrors, type SignUpInput } from "./customer-logins";

/**
 * problem: a refusal that isn't about one field, for the top of the card. checks: how many bot checks this page has used up; each new
 * number starts the box afresh, as a token works once. The password is never sent back: its field keeps it.
 */
export type SignUpState = { values: Omit<SignUpInput, "password">; fieldErrors: SignUpErrors; problem?: string; checks: number };

/**
 * "Sign up" on a business's customer pages (#479). Whoever's address it is, it ends on "Check your email", and whether an email goes
 * is only decided once that page is on its way.
 */
export async function signUpCustomerAction(prev: SignUpState, formData: FormData): Promise<SignUpState> {
  const { workspace, db } = await requirePublicWorkspace();
  const field = (name: string) => String(formData.get(name) ?? "");
  const values = { firstName: field("firstName"), surname: field("surname"), email: field("email") };
  const botCheck = field("botCheck");
  const result = await signUp(
    { db, leakedPasswords: createLeakedPasswords(), botCheck: createBotCheck(), ip: requestIp(await headers()) },
    { ...values, password: field("password"), botCheck },
  );
  if (!result.ok) {
    if ("problem" in result) return { values, fieldErrors: {}, problem: result.problem, checks: prev.checks + 1 };
    // Not ticked yet, or not looked at yet: the box may still be ticking itself, or its token still works, so it is left as it is.
    const usedUp = botCheck !== "" && result.fieldErrors.botCheck !== undefined;
    return { values, fieldErrors: result.fieldErrors, checks: prev.checks + (usedUp ? 1 : 0) };
  }
  after(() => emailSignUpLink(liveSender({ db, workspace }), result.signUpId));
  (await cookies()).set(WAITING_COOKIE, result.waiting, {
    httpOnly: true,
    sameSite: "lax",
    secure: deployment().rootUrl.startsWith("https:"),
    maxAge: SIGN_UP_LINK_MS / 1000,
    path: "/portal",
  });
  redirect("/portal/check-email");
}

/** goTo: signed in, and where the page then loads whole. */
export type SignInState = { email: string; fieldErrors: { email?: string; password?: string }; goTo?: string };

/** "Sign in" on a business's customer pages (#480), which ends on the business's page. */
export async function signInCustomerAction(_prev: SignInState, formData: FormData): Promise<SignInState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  if (!email || !password) return { email, fieldErrors: { [email ? "password" : "email"]: "Enter your email and password" } };
  const { db } = await requirePublicWorkspace();
  const { ok } = await signIn({ auth: getCustomerAuth(db), headers: await headers() }, { email, password });
  return ok ? { email, fieldErrors: {}, goTo: "/" } : { email, fieldErrors: { password: "Email or password is wrong" } };
}

/** "Sign out" in a customer's menu: this browser only, then the business's page. */
export async function signOutCustomerAction(): Promise<void> {
  await signOutCustomerHere();
  redirect("/");
}
