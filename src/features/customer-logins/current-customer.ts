import "server-only";
import { cookies, headers } from "next/headers";
import { cache } from "react";
import { publicWorkspace, requirePublicWorkspace } from "@/features/workspaces/public-workspace";
import { getCustomerAuth } from "./auth";
import { signedInCustomer, signOut, waitingSignUp, type SignedInCustomer } from "./customer-logins";

/** The browser's cookie while it waits for a sign-up's link. Only a random secret is in it. */
export const WAITING_COOKIE = "portal_waiting";

/** The customer signed in at this request's subdomain, or null: nobody is, or only as staff. */
export const customerHere = cache(async (): Promise<SignedInCustomer | null> => {
  const found = await publicWorkspace();
  return found && signedInCustomer({ db: found.db, auth: getCustomerAuth(found.db), headers: await headers() });
});

/** The sign-up that this browser waits on here, or null. */
export async function waitingSignUpHere(): Promise<{ email: string } | null> {
  const { db } = await requirePublicWorkspace();
  return waitingSignUp(db, (await cookies()).get(WAITING_COOKIE)?.value);
}

/** Signs the customer out of this browser. A staff member signed in there too stays so. */
export async function signOutCustomerHere(): Promise<void> {
  const { db } = await requirePublicWorkspace();
  await signOut({ auth: getCustomerAuth(db), headers: await headers() });
}
