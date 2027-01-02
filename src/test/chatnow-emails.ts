// For tests of whatever sends a ChatNow email (src/features/chatnow-email): the module itself, with a mail service that is a
// list. Beside testSender() (customer-emails.ts), which is for customer email.
import type { RegionDbs } from "@/db/client";
import { chatNowMail, type ChatNowMail } from "@/features/chatnow-email/chatnow-email";
import type { Mail, Mailer } from "@/lib/mailer";

export type TestChatNowMail = {
  /** What a sender is given. */
  chatNow: ChatNowMail;
  /** Every email handed to the mail service, whether or not it took it; and those it took. Empty one with its length. */
  tries: Mail[];
  mails: Mail[];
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
  return { chatNow: chatNowMail({ mailer, regionDbs, pause: async () => {} }), tries, mails, failNext: (count) => void (failures = count) };
}
