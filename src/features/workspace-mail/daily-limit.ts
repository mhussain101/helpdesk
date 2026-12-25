// On its own, without workspace-mail.ts, because the reply box and the delivery line run in the browser.
/** How many public replies a workspace can email in a day from its built-in address (#143, baseline §1k). */
export const DAILY_EMAIL_LIMIT = 100;
/** How many confirm emails and receipts together go in a day (#145), apart from the replies. */
export const AUTOMATIC_EMAIL_LIMIT = 200;
/** How many confirm emails one address is sent in any 24 hours (#145). */
export const CONFIRM_EMAILS_PER_ADDRESS = 3;
