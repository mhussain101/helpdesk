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
import { emailSignUpLink, sendAgain, SIGN_UP_LINK_MS, signIn, signUp, type SignUpErrors, type SignUpInput } from "./customer-logins";
import { emailLocked } from "./lockout";
import { requestPasswordReset, resetPassword } from "./password-reset";
import type { NextSignUpEmail } from "./sign-up-emails";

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
  if (result.emailDue) after(() => emailSignUpLink(liveSender({ db, workspace }), result.signUpId));
  await keepWaiting(result.waiting);
  redirect("/portal/check-email");
}

/** Has this browser wait for a sign-up's link, for as long as one that is sent now works. */
async function keepWaiting(waiting: string): Promise<void> {
  (await cookies()).set(WAITING_COOKIE, waiting, {
    httpOnly: true,
    sameSite: "lax",
    secure: deployment().rootUrl.startsWith("https:"),
    maxAge: SIGN_UP_LINK_MS / 1000,
    path: "/portal",
  });
}

/** What "Check your email" shows: when the email may be sent again, and what the last press was answered, if it says more than that. */
export type SendAgainState = NextSignUpEmail & { said?: "sent" | "too-many" };

/** "Send the email again" on "Check your email" (#486). Whether an email goes is only decided once the answer is on its way. */
export async function sendSignUpEmailAgainAction(): Promise<SendAgainState> {
  const { workspace, db } = await requirePublicWorkspace();
  const waiting = (await cookies()).get(WAITING_COOKIE)?.value;
  const result = await sendAgain({ db, ip: requestIp(await headers()) }, waiting);
  switch (result.state) {
    case "sent":
      after(() => emailSignUpLink(liveSender({ db, workspace }), result.signUpId));
      await keepWaiting(waiting!);
      return { ...result.next, said: "sent" };
    case "too-many":
      return { state: "ready", said: "too-many" };
    // Finished in another browser, say. The sign-up page sends on whoever is signed in by now.
    case "not-waiting":
      redirect("/portal/sign-up");
    default:
      return result;
  }
}

/** problem: a refusal that isn't about one field, for the top of the card. goTo: signed in, and where the page then loads whole. */
export type SignInState = { email: string; fieldErrors: { email?: string; password?: string }; problem?: string; goTo?: string };

/** "Sign in" on a business's customer pages (#480), which ends on the business's page; or, before the sign-up's link is opened, on "Check your email" (#490). */
export async function signInCustomerAction(_prev: SignInState, formData: FormData): Promise<SignInState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  if (!email || !password) return { email, fieldErrors: { [email ? "password" : "email"]: "Enter your email and password" } };
  const { workspace, db } = await requirePublicWorkspace();
  const result = await signIn({ db, auth: getCustomerAuth(db), headers: await headers() }, { email, password });
  if (result.ok) return { email, fieldErrors: {}, goTo: "/" };
  if (result.error === "unconfirmed") {
    await keepWaiting(result.waiting);
    redirect("/portal/check-email");
  }
  if (result.error === "too-many") return { email, fieldErrors: {}, problem: "That's too many tries for now. Try again in 15 minutes." };
  if (result.error === "locked") {
    const { newLock } = result;
    if (newLock) after(() => emailLocked(liveSender({ db, workspace }), newLock));
    return { email, fieldErrors: {}, problem: "Too many wrong passwords. This login is locked for 15 minutes." };
  }
  return { email, fieldErrors: { password: "Email or password is wrong" } };
}

/** sent: the page says so, whoever the email belongs to. problem: a refusal that isn't about the email, for the top of the card. */
export type ForgotCustomerPasswordState = { sent: boolean; email: string; error?: string; problem?: string };

/** "Send link" on a business's customer pages (#483). Whether an email goes is only decided once the answer is on its way. */
export async function forgotCustomerPasswordAction(_prev: ForgotCustomerPasswordState, formData: FormData): Promise<ForgotCustomerPasswordState> {
  const email = String(formData.get("email") ?? "");
  const { workspace, db } = await requirePublicWorkspace();
  const result = await requestPasswordReset(
    { by: liveSender({ db, workspace }), auth: getCustomerAuth(db), ip: requestIp(await headers()), afterwards: after },
    { email },
  );
  if (result.ok) return { sent: true, email };
  if ("reason" in result) return { sent: false, email, problem: "That's too many tries for now. Try again in an hour." };
  return { sent: false, email, error: result.fieldErrors.email };
}

/** goTo: the password is changed and this browser signed in, and where the page then loads whole. */
export type ChooseCustomerPasswordState = { error?: string; goTo?: string };

/** "Set new password" on the page that the emailed link opens (#483). */
export async function chooseCustomerPasswordAction(_prev: ChooseCustomerPasswordState, formData: FormData): Promise<ChooseCustomerPasswordState> {
  const { db } = await requirePublicWorkspace();
  const result = await resetPassword(
    { db, auth: getCustomerAuth(db), headers: await headers(), leakedPasswords: createLeakedPasswords() },
    { token: String(formData.get("token") ?? ""), password: String(formData.get("password") ?? "") },
  );
  if (result.ok) return { goTo: "/" };
  // Without a token the page says that the link no longer works.
  if ("reason" in result) redirect("/portal/reset-password");
  return { error: result.fieldErrors.password };
}

/** "Sign out" in a customer's menu: this browser only, then the business's page. */
export async function signOutCustomerAction(): Promise<void> {
  await signOutCustomerHere();
  redirect("/");
}
