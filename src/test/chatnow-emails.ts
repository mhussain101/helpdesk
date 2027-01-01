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

/**
 * Its mail service's ID for the first email it takes is "service-1", for the second "service-2", and so on. It waits for nothing
 * between tries. through: a mail service that what isn't refused goes on to, and whose ID it then has, for a test that reads one
 * list of every email: testSender()'s.
 */
export function testChatNowMail(regionDbs: RegionDbs, { through }: { through?: Mailer } = {}): TestChatNowMail {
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
      const answer = through ? await through.send(mail) : { id: `service-${++taken}` };
      mails.push(mail);
      return answer;
    },
  };
  return { chatNow: chatNowMail({ mailer, regionDbs, pause: async () => {} }), tries, mails, failNext: (count) => void (failures = count) };
}
