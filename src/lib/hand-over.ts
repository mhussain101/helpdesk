// Handing an email to the mail service, which can be busy or down for a moment.
import type { Mail, Mailer } from "./mailer";

/** The mail service refused an email because the domain it is from isn't verified (any more), which only a business's own can be (#207). Another try can't help. */
export class UnverifiedSender extends Error {}

/** The waits between the three tries at handing an email to the mail service. All of it has to fit in SENDING_MS (src/features/auth/bounced-email.ts). */
const WAITS_MS = [500, 1500];

/** pause: waits between tries; tests don't. */
export type HandOverDeps = { mailer: Mailer; pause?: (ms: number) => Promise<void> };

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Up to three tries; throws the last one's error, or UnverifiedSender at once. */
export async function handOver({ mailer, pause = wait }: HandOverDeps, mail: Mail): Promise<{ id: string | null }> {
  for (const ms of WAITS_MS) {
    try {
      return await mailer.send(mail);
    } catch (error) {
      if (error instanceof UnverifiedSender) throw error;
      await pause(ms);
    }
  }
  return mailer.send(mail);
}
