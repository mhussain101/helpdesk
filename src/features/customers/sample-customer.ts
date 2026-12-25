/** The sample ticket's customer (#90, baseline §1e). An example.com address never gets mail, so nothing is sent to it. */
export const SAMPLE_CUSTOMER_EMAIL = "sample.customer@example.com";

/** Whether this is the sample customer, by their email: replies to them are saved but never emailed (#142). */
export const isSampleCustomer = (email: string) => email.toLowerCase() === SAMPLE_CUSTOMER_EMAIL;
