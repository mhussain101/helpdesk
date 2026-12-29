import type { Metadata } from "next";
import { headers } from "next/headers";
import { cache, Suspense } from "react";
import { PublicPage } from "@/components/public-page";
import { Card } from "@/components/ui";
import { openDetailsLink } from "@/features/details-request/details-request";
import { senderNameOf } from "@/features/customer-email/customer-email";
import { publicWorkspace, requirePublicWorkspace } from "@/features/workspaces/public-workspace";
import { countryFromHeaders, phoneCountries } from "@/lib/phone";
import { DetailsForm } from "./details-form";

type Props = { searchParams: Promise<{ token?: string | string[] }> };

const tokenOf = async (searchParams: Props["searchParams"]) => String((await searchParams).token ?? "");

/** Once per page load, for the tab's title and the page alike. */
const openLink = cache(async (token: string) => openDetailsLink((await requirePublicWorkspace()).db, token));

const titleOf = (works: boolean) => (works ? "Your details" : "This link no longer works");

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const found = await publicWorkspace();
  if (!found) return {};
  const asked = await openLink(await tokenOf(searchParams));
  return { title: `${titleOf(asked !== null)} · ${found.workspace.name}`, description: null };
}

// The link in an "Ask for details" email (#202).
export default function DetailsPage({ searchParams }: Props) {
  return (
    <Suspense fallback={null}>
      <Details searchParams={searchParams} />
    </Suspense>
  );
}

async function Details({ searchParams }: Props) {
  const { workspace } = await requirePublicWorkspace();
  const token = await tokenOf(searchParams);
  const asked = await openLink(token);
  return (
    <PublicPage title={titleOf(asked !== null)} business={workspace.name}>
      <Card className="mt-6 md:mt-7">
        {asked ? (
          <>
            <p className="[overflow-wrap:anywhere]">{senderNameOf(workspace)} asked for these, so they can reach you about your requests.</p>
            <DetailsForm key={token} token={token} asksName={asked.asksName} countries={phoneCountries()} country={countryFromHeaders(await headers())} />
          </>
        ) : (
          <p>Your details were saved already, or the link is more than 7 days old.</p>
        )}
      </Card>
    </PublicPage>
  );
}
