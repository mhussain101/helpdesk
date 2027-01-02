// Wrong on purpose (#465): code that hands an email to the mail service itself, going round ChatNow email and customer email, and that opens a
// workspace database itself. The lint rule in eslint.config.mjs has to refuse each. ESLint reports an "eslint-disable" line that has nothing to
// silence as an error here, so a rule that stops working fails npm run check. What has no such line has to pass. Nothing uses this file.

// eslint-disable-next-line @typescript-eslint/no-restricted-imports -- the workspace databases: one set of options holds both rules
import { createWorkspaceDirectory } from "@/db/workspaces";
// eslint-disable-next-line @typescript-eslint/no-restricted-imports -- the hand-over
import { handOver } from "@/lib/hand-over";
// eslint-disable-next-line @typescript-eslint/no-restricted-imports -- the mail service
import { createServiceMailer } from "@/lib/mail-service";
// eslint-disable-next-line @typescript-eslint/no-restricted-imports -- all of the mail service, its senders included
import * as mailService from "@/lib/mail-service";
// eslint-disable-next-line @typescript-eslint/no-restricted-imports -- the mailer
import { createMailer } from "@/lib/mailer";
// eslint-disable-next-line @typescript-eslint/no-restricted-imports -- the same, from the file beside it
import { fileMailer } from "./mailer";
// eslint-disable-next-line @typescript-eslint/no-restricted-imports -- the same, given on to others
export { createMailer as another } from "../lib/mailer.ts";

// Free: what only describes an email, and what the mail service tells without being handed one.
import { mailDomains, readWebhook } from "@/lib/mail-service";
import type { Mail } from "@/lib/mailer";

export const goingRound = [createWorkspaceDirectory, handOver, createServiceMailer, mailService, createMailer, fileMailer];
// eslint-disable-next-line no-restricted-syntax -- the mailer, imported only as it is needed
export const later = async () => (await import("@/lib/mailer")).createMailer();
export const free = { mailDomains, readWebhook, describe: (mail: Mail) => mail.subject };
