// Own domains at Amazon (#205, ADR-0008): an "email identity" for each, in the workspace's own region, proven by 3 CNAME records
// ("Easy DKIM"). Amazon never tells us that one is verified, or no longer is: we ask.
import {
  AlreadyExistsException,
  CreateEmailIdentityCommand,
  DeleteEmailIdentityCommand,
  GetEmailIdentityCommand,
  NotFoundException,
  PutEmailIdentityDkimSigningAttributesCommand,
  SESv2Client,
  type DkimAttributes,
  type GetEmailIdentityCommandOutput,
  type SESv2ClientConfig,
} from "@aws-sdk/client-sesv2";
import type { DnsRecord, DomainService } from "./domain-service";
import { regionOf } from "./regions";

/**
 * On every domain the app registers (docs/agents/aws.md, ADR-0014), and never the business's name. The access key may only change a
 * domain that has this Purpose (docs/runbooks/205-own-domains.md), and so the app only takes over one that has it: our own mail domains don't.
 */
const TAGS = { Project: "ChatNow", Environment: "shared", Purpose: "An own domain that a business added in ChatNow" };

const TIMEOUT_MS = 8_000;

/** Whether a business added it, and so the app may change it. */
const isOwnDomain = ({ Tags }: GetEmailIdentityCommandOutput) => Tags?.some(({ Key, Value }) => Key === "Purpose" && Value === TAGS.Purpose) ?? false;
const NOT_OURS_TO_CHANGE = "Amazon has that domain already, and not as a business's own.";

/** requestHandler: the network, for tests. */
export function amazonDomains({ env, requestHandler }: { env: Record<string, string | undefined>; requestHandler?: SESv2ClientConfig["requestHandler"] }): DomainService {
  const { AMAZON_ACCESS_KEY_ID: accessKeyId, AMAZON_SECRET_ACCESS_KEY: secretAccessKey } = env;
  const clientIn = (region: string) => {
    if (!accessKeyId || !secretAccessKey) throw new Error("AMAZON_ACCESS_KEY_ID and AMAZON_SECRET_ACCESS_KEY must both be set. Add them in Vercel > Settings > Environment Variables.");
    return new SESv2Client({ region: regionOf(region).mail.place, credentials: { accessKeyId, secretAccessKey }, requestHandler });
  };
  const options = () => ({ abortSignal: AbortSignal.timeout(TIMEOUT_MS) });

  async function add(region: string, domain: string): Promise<DnsRecord[]> {
    const client = clientIn(region);
    try {
      const Tags = Object.entries(TAGS).map(([Key, Value]) => ({ Key, Value }));
      const made = await client.send(new CreateEmailIdentityCommand({ EmailIdentity: domain, Tags }), options());
      return recordsOf(domain, made.DkimAttributes);
    } catch (error) {
      if (!(error instanceof AlreadyExistsException)) throw error;
      // Left behind by a removal that failed half way, or by another preview.
      const there = await client.send(new GetEmailIdentityCommand({ EmailIdentity: domain }), options());
      if (!isOwnDomain(there)) throw new Error(NOT_OURS_TO_CHANGE);
      return recordsOf(domain, there.DkimAttributes);
    }
  }

  return {
    add,
    async look(region, domain, allFound) {
      const client = clientIn(region);
      try {
        const { DkimAttributes: dkim, VerifiedForSendingStatus: maySend } = await client.send(new GetEmailIdentityCommand({ EmailIdentity: domain }), options());
        const status = dkim?.Status;
        if (allFound && (status === "FAILED" || status === "NOT_STARTED")) {
          // It looks for the records for 72 hours only.
          const again = await client.send(new PutEmailIdentityDkimSigningAttributesCommand({ EmailIdentity: domain, SigningAttributesOrigin: "AWS_SES" }), options());
          return { verified: false, records: recordsOf(domain, { Tokens: again.DkimTokens, SigningHostedZone: again.SigningHostedZone ?? dkim?.SigningHostedZone }) };
        }
        // Its own records, not only VerifiedForSendingStatus: a subdomain inherits that from a domain that another business has proven.
        const verified = status === "TEMPORARY_FAILURE" ? null : status === "SUCCESS" && maySend === true;
        return { verified, records: recordsOf(domain, dkim) };
      } catch (error) {
        if (!(error instanceof NotFoundException)) throw error;
        // Taken out behind our back, as by another preview that had it too.
        return { verified: false, records: await add(region, domain) };
      }
    },
    async remove(region, domain) {
      const client = clientIn(region);
      try {
        // Asked for first: deleting one that isn't there is answered with "access denied", as the key may only delete by tag.
        if (!isOwnDomain(await client.send(new GetEmailIdentityCommand({ EmailIdentity: domain }), options()))) throw new Error(NOT_OURS_TO_CHANGE);
        await client.send(new DeleteEmailIdentityCommand({ EmailIdentity: domain }), options());
      } catch (error) {
        if (!(error instanceof NotFoundException)) throw error;
      }
    },
  };
}

function recordsOf(domain: string, dkim: Pick<DkimAttributes, "Tokens" | "SigningHostedZone"> | undefined): DnsRecord[] {
  const { Tokens: tokens = [], SigningHostedZone: zone = "dkim.amazonses.com" } = dkim ?? {};
  if (tokens.length === 0) throw new Error("Amazon gave no records for the domain.");
  return tokens.map((token) => ({ name: `${token}._domainkey.${domain}`, value: `${token}.${zone}` }));
}
