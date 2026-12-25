// What "Check your email to send your request" needs to know (#144). It is in a cookie, not the address, so a
// customer's email address stays out of URLs and logs; only the browser that sent the request has it.
import { z } from "zod";

export const REQUEST_COOKIE = "request-sent";

const sentRequest = z.object({ email: z.string(), delayed: z.boolean() });
export type SentRequest = z.infer<typeof sentRequest>;

/** The request just sent, or null when the cookie isn't there or isn't one of ours. */
export function readRequestCookie(value: string | undefined): SentRequest | null {
  try {
    return sentRequest.parse(JSON.parse(value ?? ""));
  } catch {
    return null;
  }
}
