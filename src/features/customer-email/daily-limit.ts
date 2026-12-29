// On its own, without customer-email.ts, because the reply box and delivery-words.ts run in the browser.
/** How many emails a workspace's staff can send in a day from its built-in address (#143, baseline §1k): replies, one for each person a reply goes to (#192), and "Ask for details" (#202). */
export const DAILY_EMAIL_LIMIT = 100;
/** In place of that from its own reply address (#206, baseline §1l): a safety ceiling, as every workspace shares one mail account. */
export const OWN_ADDRESS_DAILY_LIMIT = 1000;
/** From how many of those Settings mentions it. */
export const OWN_ADDRESS_LIMIT_SHOWN_FROM = 800;

/** "1,000" */
export const inThousands = (count: number) => count.toLocaleString("en-GB");
