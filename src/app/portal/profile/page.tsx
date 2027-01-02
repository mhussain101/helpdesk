import type { Metadata } from "next";
import { headers } from "next/headers";
import { Suspense } from "react";
import { PublicPage } from "@/components/public-page";
import { Card } from "@/components/ui";
import { timezoneList } from "@/features/auth/timezone";
import { senderNameOf } from "@/features/customer-email/sender";
import { myDetails } from "@/features/portal/profile";
import { requireCustomer } from "@/features/portal/require-customer";
import { publicWorkspace } from "@/features/workspaces/public-workspace";
import { countryFromHeaders, phoneCountries } from "@/lib/phone";
import { DetailsForm } from "./details-form";
import { SignOut } from "./sign-out";

const TITLE = "Profile";

export async function generateMetadata(): Promise<Metadata> {
  const found = await publicWorkspace();
  return found ? { title: `${TITLE} · ${found.workspace.name}`, description: null } : {};
}

// A signed-in customer's own details (#528, docs/DESIGN.md "The portal").
export default function ProfilePage() {
  return (
    <Suspense fallback={null}>
      <Profile />
    </Suspense>
  );
}

async function Profile() {
  const { workspace, timezones, ...reader } = await requireCustomer();
  const { email, ...details } = await myDetails(reader, countryFromHeaders(await headers()));
  return (
    <PublicPage title={TITLE} business={workspace.name} back={{ href: "/portal", label: "My requests" }}>
      <Card className="mt-6 md:mt-7">
        <h2 className="mb-5 text-xl leading-tight font-bold">Your details</h2>
        <DetailsForm details={details} email={email} senderName={senderNameOf(workspace)} countries={phoneCountries()} timezones={timezones} timezoneNames={timezoneList()} />
      </Card>
      <SignOut />
    </PublicPage>
  );
}
