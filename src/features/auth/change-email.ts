// "Change email address" on the holding page (#42, D79, D84). A browser that waits on an unfinished sign-up (it signed up,
// or signed in there) may change its address up to 3 times, without the password. The new address gets a verification
// email, every earlier link stops working, and the workspace is kept. Any address is an ordinary change: nothing looks up
// whether it is known (#216).
// Both of the holding page's email-sending presses fall under the per-IP limit of 5 an hour (#45, D87).
import { and, eq, lt, sql } from "drizzle-orm";
import type { RegionDb } from "@/db/client";
import { unfinishedSignUp } from "@/db/schema";
import type { ChatNowMail } from "@/features/chatnow-email/chatnow-email";
import { holdingPagePresses } from "./holding-page-ip-limit";
import { signUpInput } from "./sign-up";
import { findSignUp, sendVerificationEmail, type UnfinishedSignUp } from "./unfinished-sign-ups";
import { claimEmailSend, type ClaimResult } from "./verification-email";

export const EMAIL_CHANGES_ALLOWED = 3;
export const SAME_ADDRESS = "This is the address we already have. Change it, or go back and send the email again.";

/** db: the database of the sign-up's data region (region). ip: the client's IP address, for the per-IP limit (#45). Null if unknown: then the limit doesn't apply. */
type Deps = { db: RegionDb; region: string; chatNow: ChatNowMail; ip?: string | null };

const ipBlocked = (deps: Deps) => (deps.ip ? holdingPagePresses.isUsedUp(deps.db, deps.ip, new Date()) : Promise.resolve(false));
const countPress = async (deps: Deps) => {
  if (deps.ip) await holdingPagePresses.count(deps.db, deps.ip, new Date());
};

export type ChangeEmailOffer = { state: "offered" } | { state: "used-up" } | null;

/**
 * Whether the holding page shows "Change email address" (offered), the "changed 3 times" line instead (used-up), or
 * neither (null): this browser waits on no sign-up.
 */
export function changeEmailOffer(signUp: Pick<UnfinishedSignUp, "emailChanges"> | null): ChangeEmailOffer {
  if (!signUp) return null;
  return { state: signUp.emailChanges >= EMAIL_CHANGES_ALLOWED ? "used-up" : "offered" };
}

export type ChangeEmailResult =
  | { ok: true; email: string }
  | { ok: false; fieldErrors: { email: string } }
  | { ok: false; reason: "not-offered" | "used-up" | "too-many" };

export async function changeEmail(deps: Deps, signUpId: string, raw: { email: string }): Promise<ChangeEmailResult> {
  const signUp = await findSignUp(deps.db, signUpId);
  const offer = changeEmailOffer(signUp);
  if (!signUp || !offer) return { ok: false, reason: "not-offered" };
  if (offer.state === "used-up") return { ok: false, reason: "used-up" };

  // The same check, and the same message, as the sign-up form.
  const parsed = signUpInput.shape.email.safeParse(raw.email);
  if (!parsed.success) return { ok: false, fieldErrors: { email: parsed.error.issues[0].message } };
  const email = parsed.data;
  // Too many presses from this IP (#45): refused before anything changes. A refused change isn't counted.
  if (await ipBlocked(deps)) return { ok: false, reason: "too-many" };
  if (email === signUp.email) return { ok: false, fieldErrors: { email: SAME_ADDRESS } };

  // The change, its count and the end of every earlier link (and of news of its email, #274) are one statement, so two submits at once can't make a 4th.
  const changed = await deps.db
    .update(unfinishedSignUp)
    .set({ email, emailChanges: sql`${unfinishedSignUp.emailChanges} + 1`, linkHash: null, linkExpiresAt: null, emailServiceId: null, emailBouncedAt: null })
    .where(and(eq(unfinishedSignUp.id, signUpId), lt(unfinishedSignUp.emailChanges, EMAIL_CHANGES_ALLOWED)))
    .returning({ id: unfinishedSignUp.id });
  // Another tab made the last change, or opened the link.
  if (changed.length === 0) return { ok: false, reason: "used-up" };

  // Under the new address's own wait and daily limit. Held back by either, it goes on "Send the email again".
  if ((await claimEmailSend(deps.db, email)).status === "sent") await sendVerificationEmail(deps, { id: signUpId, email });
  await countPress(deps);
  return { ok: true, email };
}

/** verified: the sign-up is finished, or deleted, meanwhile. */
export type HoldingPageResendResult = ClaimResult | { status: "verified" } | { status: "too-many" };

/** "Send the email again": to the sign-up's address, if that address's wait and daily limit allow. */
export async function resendFromHoldingPage(deps: Deps, signUpId: string): Promise<HoldingPageResendResult> {
  // Too many presses from this IP (#45). Only a press that sends an email is counted.
  if (await ipBlocked(deps)) return { status: "too-many" };
  const signUp = await findSignUp(deps.db, signUpId);
  if (!signUp) return { status: "verified" };
  const claim = await claimEmailSend(deps.db, signUp.email);
  if (claim.status !== "sent") return claim;
  await sendVerificationEmail(deps, signUp);
  await countPress(deps);
  return claim;
}
