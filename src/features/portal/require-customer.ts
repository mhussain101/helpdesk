import "server-only";
import { redirect } from "next/navigation";
import { customerHere } from "@/features/customer-logins/current-customer";
import type { SignedInCustomer } from "@/features/customer-logins/customer-logins";
import { requirePublicWorkspace } from "@/features/workspaces/public-workspace";
import type { PublicWorkspace } from "@/features/workspaces/workspaces";

/** timezone: the one their times are shown in. Until they choose their own (#500), the workspace's. */
export type CustomerInWorkspace = PublicWorkspace & { customer: SignedInCustomer; timezone: string };

/**
 * The customer signed in at this request's subdomain, in its workspace's database (#518): what every page and action of the portal starts with,
 * before it asks ./requests. Anyone else goes to the customers' sign-in, a staff member too: no staff session is read here (ADR 0015).
 */
export async function requireCustomer(): Promise<CustomerInWorkspace> {
  const { workspace, db } = await requirePublicWorkspace();
  const customer = await customerHere();
  if (!customer) redirect("/portal/sign-in");
  return { workspace, db, customer, timezone: workspace.timezone || "UTC" };
}
