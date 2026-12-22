// Sign-up with an email that already has an account (#6). Nothing on screen differs from a new sign-up; the
// address is emailed "You already have an account" instead, under the holding page's wait and daily limit.
import type { Db } from "@/db/client";
import { staffLink } from "@/features/tenancy/links";
import type { Mail, Mailer } from "@/lib/mailer";
import { claimEmailSend, type ClaimResult } from "./verification-email";

/** Its links open the account's own subdomain (#78). */
export async function existingAccountEmail(db: Db, to: string): Promise<Mail> {
  const signIn = await staffLink(db, { email: to }, `/sign-in?email=${encodeURIComponent(to)}`);
  const reset = await staffLink(db, { email: to }, "/forgot-password");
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
