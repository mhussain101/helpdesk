// For tests of whatever sends a ChatNow email (src/features/chatnow-email): the module itself, with a mail service that is a
// list. Beside testSender() (customer-emails.ts), which is for customer email. Its list is the test's mailbox too (#475): the emails to one address,
// and the link that confirms a sign-up or resets a password.
import type { RegionDbs } from "@/db/client";
import { chatNowMail, type ChatNowMail } from "@/features/chatnow-email/chatnow-email";
import type { Mail, Mailer } from "@/lib/mailer";

/** What a "Confirm your email address" link names, as verifyLink() takes it: the data region and the token. href: the link as the email has it. */
export type ConfirmLink = { region: string | null; token: string; href: string };

export type TestChatNowMail = {
  /** What a sender is given. */
  chatNow: ChatNowMail;
  /** Every email handed to the mail service, whether or not it took it; and those it took. Empty one with its length. */
  tries: Mail[];
  mails: Mail[];
  /** Those it took for this address, oldest first: all of them, or those with this subject. */
  mailsTo(address: string, subject?: string): Mail[];
  /** The newest confirm link sent to this address. Throws when there is none. */
  confirmLinkTo(address: string): ConfirmLink;
  /** The same of a staff login's reset links, as resetPassword() takes it. */
  resetLinkTo(address: string): { token: string };
  /** The mail service refuses this many of the next tries: all of them for Infinity, none for 0. */
  failNext(tries: number): void;
};

type Options = {
  /** testSender()'s mailer, for a test that reads one list of every email: what isn't refused goes on to it, and has its ID. */
  through?: Mailer;
  /** The mail service's ID for each email it takes: "service-1", "service-2" and so on, unless this says otherwise. */
  serviceId?: (count: number) => string | null;
  /** What the mail service refuses this email with, at each try, or null when it takes it. */
  refusal?: (mail: Mail) => Error | null;
  /** The mail service answers only once this is done. */
  answersAfter?: Promise<void>;
};

/** The link to this page in an email, if it has one. */
const linkIn = (mail: Pick<Mail, "text">, page: string): URL | undefined =>
  mail.text.match(/https?:\/\/\S+/g)?.map((href) => new URL(href)).find(({ pathname }) => pathname === page);

const asConfirmLink = ({ searchParams, href }: URL): ConfirmLink => ({ region: searchParams.get("region"), token: searchParams.get("token")!, href });

/** The confirm link in this one email. Throws when it has none. */
export function confirmLinkIn(mail: Pick<Mail, "text">): ConfirmLink {
  const link = linkIn(mail, "/verify-email");
  if (!link) throw new Error("No confirm link in the email");
  return asConfirmLink(link);
}

/** It waits for nothing between tries. */
export function testChatNowMail(
  regionDbs: RegionDbs,
  { through, serviceId = (count) => `service-${count}`, refusal = () => null, answersAfter }: Options = {},
): TestChatNowMail {
  const [tries, mails]: Mail[][] = [[], []];
  let failures = 0;
  let taken = 0;
  const mailer: Mailer = {
    async send(mail) {
      tries.push(mail);
      if (failures > 0) {
        failures -= 1;
        throw new Error(`The mail service is down for ${mail.to}`);
      }
      const refused = refusal(mail);
      if (refused) throw refused;
      await answersAfter;
      const answer = through ? await through.send(mail) : { id: serviceId(++taken) };
      mails.push(mail);
      return answer;
    },
  };
  const mailsTo = (address: string, subject?: string) => mails.filter((mail) => mail.to === address && (subject === undefined || mail.subject === subject));
  const newestLinkTo = (address: string, page: string): URL => {
    const link = mailsTo(address).flatMap((mail) => linkIn(mail, page) ?? []).at(-1);
    if (!link) throw new Error(`No email to ${address} has a link to ${page}`);
    return link;
  };
  return {
    chatNow: chatNowMail({ mailer, regionDbs, pause: async () => {} }),
    tries,
    mails,
    mailsTo,
    confirmLinkTo: (address) => asConfirmLink(newestLinkTo(address, "/verify-email")),
    resetLinkTo: (address) => ({ token: newestLinkTo(address, "/reset-password").searchParams.get("token")! }),
    failNext: (count) => void (failures = count),
  };
}
