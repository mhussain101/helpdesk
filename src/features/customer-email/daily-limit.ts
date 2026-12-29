// On its own, without customer-email.ts, because the reply box and delivery-words.ts run in the browser.
/** How many emails a workspace's staff can send in a day from its built-in address (#143, baseline §1k): replies, one for each person a reply goes to (#192), and "Ask for details" (#202). */
export const DAILY_EMAIL_LIMIT = 100;
/** In place of that from its own reply address (#206, baseline §1l): a safety ceiling, as every workspace shares one mail account. */
export const REPLY_ADDRESS_DAILY_LIMIT = 1000;
/** From how many of those Settings mentions it. */
const REPLY_ADDRESS_LIMIT_SHOWN_FROM = 800;

/** The day's limit when Settings is to mention it, or null: one of 1,000 only once it is near. */
export function limitInSettings(hasReplyAddress: boolean, usedToday: number): number | null {
  if (!hasReplyAddress) return DAILY_EMAIL_LIMIT;
  return usedToday >= REPLY_ADDRESS_LIMIT_SHOWN_FROM ? REPLY_ADDRESS_DAILY_LIMIT : null;
}

/** 1000 as "1,000". */
export const withCommas = (count: number) => count.toLocaleString("en-GB");
