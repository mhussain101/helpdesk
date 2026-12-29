// Handing an email to the mail service, which can be busy or down for a moment.
import type { Mail, Mailer } from "./mailer";

/** The waits between the three tries at handing an email to the mail service. */
const WAITS_MS = [500, 1500];

/** pause: waits between tries; tests don't. */
export type HandOverDeps = { mailer: Mailer; pause?: (ms: number) => Promise<void> };

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Up to three tries; throws the last one's error. */
export async function handOver({ mailer, pause = wait }: HandOverDeps, mail: Mail): Promise<{ id: string | null }> {
  for (const ms of WAITS_MS) {
    try {
      return await mailer.send(mail);
    } catch {
      await pause(ms);
    }
  }
  return mailer.send(mail);
}
