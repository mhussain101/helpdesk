// What the mail service says (WebhookCall), handled in one place (#313): the webhook and the test page both give it here, and
// neither does any of this itself. A new thing the service can say is added to WebhookCall and to this.
import type { RegionDbs } from "@/db/client";
import { recordSignUpBounce } from "@/features/auth/bounced-email";
import { recordOutcome, type Outcome } from "@/features/customer-email/customer-email";
import type { FindingDeps } from "@/features/customer-email/sender";
import { countStaffBounce } from "@/features/email-counts/staff-emails";
import { receiveDomainState } from "@/features/settings/own-domain";
import type { FileStore } from "@/lib/file-store";
import type { WebhookCall } from "@/lib/mail-service";
import { receiveBounce, type Bounced } from "./bounces";
import { receiveEmail, type Received } from "./receiving";

/**
 * What came of a call. received: what an email that came in became, in each workspace it was to. bounced, delivered: the customer's
 * email that it was about. signUpBounced: it was a sign-up's newest email. domain: the workspace, by name, whose own domain it was about.
 */
export type Handled = { received: Received[]; bounced: Bounced | null; delivered: Outcome<null> | null; signUpBounced: boolean; domain: { workspace: string } | null };

const NOTHING: Handled = { received: [], bounced: null, delivered: null, signUpBounced: false, domain: null };

/** Does what a call asks for, except the emails that follow from it, which its caller sends. Throws when that can't be done yet: the service then calls again. */
export async function handleCall(deps: FindingDeps & { regionDbs: RegionDbs; store: FileStore }, call: WebhookCall): Promise<Handled> {
  switch (call.state) {
    case "received":
      return { ...NOTHING, received: await receiveEmail(deps, call.email) };
    case "undelivered": {
      // To a workspace's customer, or else its staff (#287), or else someone signing up (#274).
      const bounced = await receiveBounce(deps, call.email);
      if (bounced || (await countStaffBounce(deps, call.email))) return { ...NOTHING, bounced };
      return { ...NOTHING, signUpBounced: await recordSignUpBounce(deps.regionDbs, call.email) };
    }
    case "undelivered-now":
      return { ...NOTHING, signUpBounced: await recordSignUpBounce(deps.regionDbs, call.email) };
    case "delivered":
      return { ...NOTHING, delivered: await recordOutcome(deps, call.email) };
    case "domain":
      return { ...NOTHING, domain: await receiveDomainState(deps, call) };
    case "refused":
    case "ignored":
      return NOTHING;
  }
}
