import "server-only";
// What the app frame shows of the signed-in staff member (#80): the avatar menu, and what "Your details" (#81) opens
// with. Read fresh on every page, so a change in "Your details" shows at once.
import { headers } from "next/headers";
import type { AccountMenuProps } from "@/components/account-menu";
import { addressDomain } from "@/features/tenancy/site";
import type { DetailsValues } from "@/features/your-details/actions";
import { getDetails } from "@/features/your-details/your-details";
import { may } from "@/features/workspaces/permissions";
import type { StaffInWorkspace } from "@/features/workspaces/workspaces";
import { countryFromHeaders } from "@/lib/phone";
import { initials, staffName } from "./staff-name";

export async function frameAccount({ staff, workspace, db }: StaffInWorkspace): Promise<{ account: AccountMenuProps; details: DetailsValues }> {
  const { firstName, surname, phone, ticketEmails } = await getDetails(db, staff.id);
  const names = { firstName, surname, email: staff.email };
  return {
    account: {
      initials: initials(names),
      name: staffName(names),
      email: staff.email,
      workspaceName: workspace.name,
      address: `${workspace.slug}.${addressDomain()}`,
      hasSettings: may(staff, "settings"),
    },
    // With no phone saved, the country the visitor is in, as onboarding chooses it.
    details: { firstName, surname, country: phone?.country ?? countryFromHeaders(await headers()), number: phone?.number ?? "", ticketEmails },
  };
}
