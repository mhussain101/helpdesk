// Sign-up with an email that already has an account (#6). Nothing on screen differs from a new sign-up; the
// address is emailed "You already have an account" instead, under the holding page's wait and daily limit.
import { eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import { user } from "@/db/schema";
import { appLink } from "@/lib/auth";
import type { Mail, Mailer } from "@/lib/mailer";
import { claimEmailSend, type ClaimResult } from "./verification-email";

export function existingAccountEmail(to: string): Mail {
  const signIn = appLink(`/sign-in?email=${encodeURIComponent(to)}`);
  // The reset page arrives with #10.
  const reset = appLink("/forgot-password");
  return {
    to,
    subject: "You already have an account",
    text:
      `Someone tried to sign up with this email address, but you already have an account.\n\n` +
      `Sign in:\n${signIn}\n\n` +
      `Forgot your password? Reset it:\n${reset}\n\n` +
      `If this wasn't you, you can ignore this email. Nothing has changed.`,
    html:
      `<p>Someone tried to sign up with this email address, but you already have an account.</p>` +
      `<p><a href="${signIn}">Sign in</a></p>` +
      `<p>Forgot your password? <a href="${reset}">Reset it</a></p>` +
      `<p>If this wasn't you, you can ignore this email. Nothing has changed.</p>`,
  };
}

/** Sends "You already have an account" if the wait and the daily limit allow it. Sign-up and resend both use it. */
export async function resendExistingAccountEmail(deps: { db: Db; mailer: Mailer }, userId: string): Promise<ClaimResult> {
  const [person] = await deps.db.select({ email: user.email }).from(user).where(eq(user.id, userId));
  if (!person) throw new Error("No such user");
  const claim = await claimEmailSend(deps.db, userId);
  if (claim.status === "sent") await deps.mailer.send(existingAccountEmail(person.email));
  return claim;
}
