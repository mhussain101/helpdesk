import type { Metadata } from "next";
import { headers } from "next/headers";
import { Suspense } from "react";
import { PublicPage } from "@/components/public-page";
import { ButtonLink, Card, Strong } from "@/components/ui";
import { openLink } from "@/features/web-form/open-link";
import { publicWorkspace, requirePublicWorkspace } from "@/features/workspaces/public-workspace";
import { countryFromHeaders, phoneCountries } from "@/lib/phone";
import { OneMoreThing } from "./one-more-thing";

type Props = { searchParams: Promise<{ token?: string | string[] }> };

const tokenOf = async (searchParams: Props["searchParams"]) => String((await searchParams).token ?? "");

const titles = { sent: "Request sent", already: "Request sent", held: "Request sent", gone: "This link no longer works" };

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const found = await publicWorkspace();
  if (!found) return {};
  const { state } = await openLink(await tokenOf(searchParams));
  return { title: `${titles[state]} · ${found.workspace.name}`, description: null };
}

// The link in the confirm email (#144). Opening it sends the request: one tap, though a mail scanner that opens links
// may get there first (baseline §1k accepts that).
export default function ConfirmPage({ searchParams }: Props) {
  return (
    <Suspense fallback={null}>
      <Confirm searchParams={searchParams} />
    </Suspense>
  );
}

async function Confirm({ searchParams }: Props) {
  const { workspace } = await requirePublicWorkspace();
  const token = await tokenOf(searchParams);
  const result = await openLink(token);
  return (
    <PublicPage title={titles[result.state]} business={workspace.name}>
      <Card className="mt-6 md:mt-7">
        {result.state === "sent" && (
          <p>
            Your reference is <Strong>#{result.number}</Strong>. We&apos;ll reply by email to <Strong>{result.email}</Strong>.
          </p>
        )}
        {result.state === "already" && (
          <p>
            This request was already sent. Its reference is <Strong>#{result.number}</Strong>.
          </p>
        )}
        {result.state === "held" && (
          <p>
            We&apos;ll reply by email to <Strong>{result.email}</Strong>.
          </p>
        )}
        {result.state === "gone" && (
          <>
            <p>Send your request again.</p>
            <ButtonLink href="/contact" look="primary" className="mt-5 w-full">
              Contact us
            </ButtonLink>
          </>
        )}
      </Card>
      {result.state !== "gone" && (
        <OneMoreThing
          key={token}
          ask={result.askPhone}
          token={token}
          countries={phoneCountries()}
          country={countryFromHeaders(await headers())}
        />
      )}
    </PublicPage>
  );
}
