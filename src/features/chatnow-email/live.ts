import "server-only";
import { getRegionDb } from "@/db/client";
import { createMailer } from "@/lib/mailer";
import { chatNowMail, type ChatNowMail } from "./chatnow-email";

// The only file that gives ChatNow email the app's own mail service and region databases.

/** What sends ChatNow's emails in the app. Throws when the mail service isn't set up. */
export const liveChatNowMail = (): ChatNowMail => chatNowMail({ mailer: createMailer(), regionDbs: getRegionDb });
