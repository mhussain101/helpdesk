import "server-only";
import { cookies, headers } from "next/headers";
import { cache } from "react";
import { publicWorkspace, requirePublicWorkspace } from "@/features/workspaces/public-workspace";
import { getCustomerAuth } from "./auth";
import { signedInCustomer, signOut, waitingSignUp, type SignedInCustomer } from "./customer-logins";
import { nextSignUpEmail, type NextSignUpEmail } from "./sign-up-emails";

/** The browser's cookie while it waits for a sign-up's link. Only a random secret is in it. */
export const WAITING_COOKIE = "portal_waiting";

/** The customer signed in at this request's subdomain, or null: nobody is, or only as staff. */
export const customerHere = cache(async (): Promise<SignedInCustomer | null> => {
  const found = await publicWorkspace();
  return found && signedInCustomer({ db: found.db, auth: getCustomerAuth(found.db), headers: await headers() });
});

/** The sign-up that this browser waits on here, or null. next: when its email may be sent again. */
export async function waitingSignUpHere(): Promise<{ id: string; email: string; next: NextSignUpEmail } | null> {
  const { db } = await requirePublicWorkspace();
  const waiting = await waitingSignUp(db, (await cookies()).get(WAITING_COOKIE)?.value);
  return waiting && { ...waiting, next: await nextSignUpEmail(db, waiting.email) };
}

/** Signs the customer out of this browser. A staff member signed in there too stays so. */
export async function signOutCustomerHere(): Promise<void> {
  const { db } = await requirePublicWorkspace();
  await signOut({ auth: getCustomerAuth(db), headers: await headers() });
}
