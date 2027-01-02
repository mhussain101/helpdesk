import type { Metadata } from "next";
import { cache, Suspense } from "react";
import { PublicPage } from "@/components/public-page";
import { ButtonLink, Card, Strong } from "@/components/ui";
import { senderNameOf } from "@/features/customer-email/sender";
import { openUploadLink } from "@/features/upload-links/upload-links";
import { publicWorkspace, requirePublicWorkspace } from "@/features/workspaces/public-workspace";
import { FULL, FullStore } from "./full-store";
import { SendFilesForm } from "./send-files-form";

type Props = { searchParams: Promise<{ token?: string | string[] }> };

const tokenOf = async (searchParams: Props["searchParams"]) => String((await searchParams).token ?? "");

/** Once per page load, for the tab's title and the page alike. */
const openLink = cache(async (token: string) => openUploadLink((await requirePublicWorkspace()).db, token));

const GONE = "This link no longer works";

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const found = await publicWorkspace();
  if (!found) return {};
  const request = await openLink(await tokenOf(searchParams));
  // The address holds the link's token, which no other site may be told.
  return { title: `${!request ? GONE : request.full ? FULL : "Send files"} · ${found.workspace.name}`, description: null, referrer: "no-referrer" };
}

// The button in the email of a reply with an upload link (#505). Outside /portal: it works for whoever has it, with no sign-in.
export default function SendFilesPage({ searchParams }: Props) {
  return (
    <Suspense fallback={null}>
      <SendFiles searchParams={searchParams} />
    </Suspense>
  );
}

async function SendFiles({ searchParams }: Props) {
  const { workspace } = await requirePublicWorkspace();
  const token = await tokenOf(searchParams);
  const request = await openLink(token);
  const sender = senderNameOf(workspace);
  if (request?.full) return <FullStore business={workspace.name} sender={sender} />;
  return (
    <PublicPage title={request ? `Send files to ${sender}` : GONE} business={workspace.name}>
      <Card className="mt-6 md:mt-7">
        {request ? (
          <>
            <p className="[overflow-wrap:anywhere]">
              {sender} asked you for files about your request <Strong>{request.subject}</Strong> (#{request.number}).
            </p>
            <SendFilesForm token={token} />
          </>
        ) : (
          <>
            <p className="[overflow-wrap:anywhere]">Your files were sent already, or the link has expired. To send more, reply to {sender}&apos;s email.</p>
            <ButtonLink href="/contact" look="primary" className="mt-5 w-full">
              Contact us
            </ButtonLink>
          </>
        )}
      </Card>
    </PublicPage>
  );
}
