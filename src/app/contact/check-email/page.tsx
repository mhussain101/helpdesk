import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { PublicPage } from "@/components/public-page";
import { Card } from "@/components/ui";
import { readRequestCookie, REQUEST_COOKIE } from "@/features/web-form/request-cookie";
import { publicWorkspace, requirePublicWorkspace } from "@/features/workspaces/public-workspace";
import { ForgetDraft } from "./forget-draft";

export async function generateMetadata(): Promise<Metadata> {
  const found = await publicWorkspace();
  return found ? { title: `Check your email · ${found.workspace.name}`, description: null } : {};
}

// After "Send request" (#144): the request waits for its sender to open the emailed link.
export default function CheckRequestEmailPage() {
  return (
    <Suspense fallback={null}>
      <CheckRequestEmail />
    </Suspense>
  );
}

async function CheckRequestEmail() {
  const { workspace } = await requirePublicWorkspace();
  const sent = readRequestCookie((await cookies()).get(REQUEST_COOKIE)?.value);
  if (!sent) redirect("/contact");
  const email = <span className="font-semibold [overflow-wrap:anywhere]">{sent.email}</span>;
  return (
    <PublicPage title="Check your email to send your request" business={workspace.name}>
      <Card className="mt-6 md:mt-7">
        {sent.delayed ? (
          <p>
            Our email isn&apos;t working right now, so your link to {email} may take a day or so to arrive. We&apos;ve kept your request: you
            don&apos;t need to send it again.
          </p>
        ) : (
          <p>
            We sent a link to {email}. Your request is sent when you open it. The link works for 7 days.
          </p>
        )}
      </Card>
      <ForgetDraft business={workspace.slug} requestId={sent.id} />
    </PublicPage>
  );
}
