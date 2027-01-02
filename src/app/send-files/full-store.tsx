import { PublicPage } from "@/components/public-page";
import { Card } from "@/components/ui";

export const FULL = "Files can't be sent right now";

/** What the customer sees when the workspace's 1 GB has no room for their files (#506). Their link isn't used up. */
export function FullStore({ business, sender }: { business: string; sender: string }) {
  return (
    <PublicPage title={FULL} business={business}>
      <Card className="mt-6 md:mt-7">
        <p className="[overflow-wrap:anywhere]">Reply to {sender}&apos;s email to let them know.</p>
      </Card>
    </PublicPage>
  );
}
