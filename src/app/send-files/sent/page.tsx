import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { PublicPage } from "@/components/public-page";
import { Card } from "@/components/ui";
import { senderNameOf } from "@/features/customer-email/sender";
import { FILES_SENT_COOKIE, readFilesSent } from "@/features/upload-links/files-sent-cookie";
import { publicWorkspace, requirePublicWorkspace } from "@/features/workspaces/public-workspace";

export async function generateMetadata(): Promise<Metadata> {
  const found = await publicWorkspace();
  return found ? { title: `Files sent · ${found.workspace.name}`, description: null } : {};
}

// After files were sent through an upload link (#506).
export default function FilesSentPage() {
  return (
    <Suspense fallback={null}>
      <FilesSent />
    </Suspense>
  );
}

async function FilesSent() {
  const { workspace } = await requirePublicWorkspace();
  const count = readFilesSent((await cookies()).get(FILES_SENT_COOKIE)?.value);
  if (count === null) redirect("/contact");
  return (
    <PublicPage title="Files sent" business={workspace.name}>
      <Card className="mt-6 md:mt-7">
        <p className="[overflow-wrap:anywhere]">
          Thanks. {senderNameOf(workspace)} has your {count === 1 ? "file" : `${count} files`} and will reply by email.
        </p>
      </Card>
    </PublicPage>
  );
}
