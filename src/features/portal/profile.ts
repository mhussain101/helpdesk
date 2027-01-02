// A customer's own details, as Profile shows and saves them (#528, docs/requirements/later/portal.md "Profile"). Each function starts from who is
// signed in (requireCustomer, ./require-customer.ts), so nobody reaches another customer's. The name and the phone number are the customer
// record's own; the time zone is their login's (decision 167). A suspended customer's are saved as anyone's (decision 171).
import { placeTimezone, TIMEZONE_INVALID } from "@/features/auth/timezone";
import { chooseTimezone } from "@/features/customer-logins/customer-logins";
import { customerForm, getCustomer, parseOwnDetails, saveOwnDetails, type OwnDetailsErrors, type OwnDetailsInput } from "@/features/customers/customers";
import type { PortalCustomer } from "./requests";

/** What the form opens with. country: a saved phone number's own, else the visitor's. */
export type MyDetails = OwnDetailsInput & { email: string };

export async function myDetails({ db, customer }: PortalCustomer, visitorsCountry: string): Promise<MyDetails> {
  const saved = await getCustomer(db, customer.id);
  if (!saved) throw new Error(`Customer ${customer.id} not found.`);
  return customerForm(saved, visitorsCountry);
}

/** timezone: the one they chose, or null when they chose none this time, which leaves it as it was (decision 528.1). */
export type DetailsInput = OwnDetailsInput & { timezone: string | null };
export type DetailsErrors = OwnDetailsErrors & { timezone?: string };

/** Saves all of it together, or nothing: every bad field gets its message. An empty number removes the phone number. */
export async function saveMyDetails({ db, customer }: PortalCustomer, raw: DetailsInput): Promise<{ ok: true } | { ok: false; fieldErrors: DetailsErrors }> {
  const details = parseOwnDetails(raw);
  const timezone = raw.timezone === null ? null : placeTimezone(raw.timezone);
  const badTimezone = raw.timezone !== null && timezone === null;
  if (!details.ok || badTimezone) {
    return { ok: false, fieldErrors: { ...(details.ok ? {} : details.fieldErrors), ...(badTimezone && { timezone: TIMEZONE_INVALID }) } };
  }
  await db.transaction(async (tx) => {
    await saveOwnDetails(tx, customer.id, details.values);
    if (timezone) await chooseTimezone(tx, customer.id, timezone);
  });
  return { ok: true };
}
