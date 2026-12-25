import type { Metadata } from "next";
import { after } from "next/server";
import { cache, Suspense } from "react";
import { PublicPage } from "@/components/public-page";
import { ButtonLink, Card } from "@/components/ui";
import { confirmRequest } from "@/features/web-form/requests";
import { sendReceipt } from "@/features/workspace-mail/workspace-mail";
import { publicWorkspace, requirePublicWorkspace } from "@/features/workspaces/public-workspace";
import { createMailer } from "@/lib/mailer";

type Props = { searchParams: Promise<{ token?: string | string[] }> };

/** Opens the link once per request, for the tab's title and the page alike; a first opening's receipt goes after the page. */
const openLink = cache(async (token: string) => {
  const { workspace, openDb } = await requirePublicWorkspace();
  const db = await openDb();
  const result = await confirmRequest(db, token);
  if (result.state === "sent") after(() => sendReceipt({ db, workspace, mailer: createMailer() }, result.receipt));
  return result;
});

const tokenOf = async (searchParams: Props["searchParams"]) => String((await searchParams).token ?? "");

const titles = { sent: "Request sent", already: "Request sent", gone: "This link no longer works" };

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
  const result = await openLink(await tokenOf(searchParams));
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
        {result.state === "gone" && (
          <>
            <p>Send your request again.</p>
            <ButtonLink href="/contact" variant="primary" className="mt-5 w-full">
              Contact us
            </ButtonLink>
          </>
        )}
      </Card>
    </PublicPage>
  );
}

function Strong({ children }: { children: React.ReactNode }) {
  return <span className="font-semibold [overflow-wrap:anywhere]">{children}</span>;
}
