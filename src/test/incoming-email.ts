// For tests: an email arriving (#473, spec #471), on the clean workspaces of acme.ts. The only place where an email to hand to receiving is written out, so
// a new field on one is one edit in the tests. Amazon's own notices, which are what the mail service sends, are in amazon.ts.
import { send } from "@/features/customer-email/customer-email";
import { receiveEmail, type Received } from "@/features/receiving/receiving";
import type { FileStore } from "@/lib/file-store";
import type { IncomingEmail } from "@/lib/mailer";
import { main, regionDbs, workspaces } from "./acme";
import type { TestSender } from "./customer-emails";

let written = 0;

/** Tom Baker's email to Acme's built-in address, each with its own Message-ID. values: only what is different about it. */
export const emailFromTom = (values: Partial<IncomingEmail> = {}): IncomingEmail => ({
  messageId: `<tom-${++written}@example.com>`,
  to: ["acme@mail.chatnow.help"],
  toList: [],
  ccList: [],
  from: { name: "Tom Baker", address: "tom@example.com" },
  subject: "Where is my parcel",
  text: "It was due on Monday.",
  html: "",
  files: [],
  answers: [],
  automatic: null,
  verdict: null,
  ...values,
});

type Arrival = {
  /** For its files. */
  store: FileStore;
  /** What sends its receipt afterwards, as the webhook does; null when this test sends none. */
  receiptBy: TestSender | null;
  now?: Date;
};

/** Tom's email, with what is different about it, is handed to receiving, whose answer this gives back. */
export async function emailArrives(values: Partial<IncomingEmail>, { store, receiptBy, now = new Date() }: Arrival): Promise<Received[]> {
  const received = await receiveEmail({ main, regionDbs, workspaces, store }, emailFromTom(values), now);
  if (!receiptBy) return received;
  for (const { db, workspace, receipt } of received) if (receipt) await send(receiptBy.sender({ db, workspace }), receipt);
  return received;
}
