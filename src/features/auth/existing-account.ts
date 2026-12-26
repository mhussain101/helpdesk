// Sign-up with an email that already has an unfinished sign-up (#6; one with a verified login makes a sign-up of its
// own since #215, and #216 lets every sign-up stand alone). Nothing on screen differs from a new sign-up; the
// address is emailed "You already have an account" instead, under the holding page's wait and daily limit.
import type { Db } from "@/db/client";
import { signUpLink } from "@/features/tenancy/links";
import type { Mail, Mailer } from "@/lib/mailer";
import { claimEmailSend, type ClaimResult } from "./verification-email";

/** Its links open the subdomain that sign-up holds (#78). */
export async function existingAccountEmail(db: Db, to: string): Promise<Mail> {
  const signIn = await signUpLink(db, to, `/sign-in?email=${encodeURIComponent(to)}`);
  const reset = await signUpLink(db, to, "/forgot-password");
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

/** Sends "You already have an account" to this address if its wait and daily limit allow it. */
export async function resendExistingAccountEmail(deps: { db: Db; mailer: Mailer }, address: string): Promise<ClaimResult> {
  const claim = await claimEmailSend(deps.db, address);
  if (claim.status === "sent") await deps.mailer.send(await existingAccountEmail(deps.db, address));
  return claim;
}
