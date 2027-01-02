import "server-only";
import { redirect } from "next/navigation";
import { customerHere } from "@/features/customer-logins/current-customer";
import type { SignedInCustomer } from "@/features/customer-logins/customer-logins";
import { requirePublicWorkspace } from "@/features/workspaces/public-workspace";
import type { PublicWorkspace } from "@/features/workspaces/workspaces";

/** chosen: the time zone the customer chose in Profile (#528), or null. workspace: the workspace's. */
export type CustomerTimezones = { chosen: string | null; workspace: string };

/** timezones: which one their times are shown in is for the browser to say, until they have chosen (CustomerTime, src/components/customer-time.tsx). */
export type CustomerInWorkspace = PublicWorkspace & { customer: SignedInCustomer; timezones: CustomerTimezones };

/**
 * The customer signed in at this request's subdomain, in its workspace's database (#518): what every page and action of the portal starts with,
 * before it asks ./requests. Anyone else goes to the customers' sign-in, a staff member too: no staff session is read here (ADR 0015).
 */
export async function requireCustomer(): Promise<CustomerInWorkspace> {
  const { workspace, db } = await requirePublicWorkspace();
  const customer = await customerHere();
  if (!customer) redirect("/portal/sign-in");
  return { workspace, db, customer, timezones: { chosen: customer.timezone, workspace: workspace.timezone || "UTC" } };
}
