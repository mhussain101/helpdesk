// What the screen says became of a public reply's email (#250, docs/DESIGN.md "Emailing a reply"): the mark by its time,
// the mark's details, the line under one that wasn't sent, and the toasts. Without customer-email.ts, as it runs in the browser.
import { DAILY_EMAIL_LIMIT, withCommas } from "./daily-limit";
import type { Delivery } from "./deliveries";

/** How the mark, or one line of its details, is drawn. */
export type DeliveryLook = "sending" | "emailed" | "delivered" | "failed" | "not_emailed";
type Line = { look: DeliveryLook; words: string };

const couldNot = (addresses: string) => `Couldn't be delivered to ${addresses}`;

/** The addresses that failed. One that bounced before #190 names none: it was for one address. */
const failedOf = ({ state, to, failed }: Delivery) => (state === "bounced" && failed.length === 0 ? [to] : failed);

/** "3 emails and only 2 of today's 100 are left": what a reply to this many people needs, when some are left but too few (#192). */
const needsMore = (needed: number, left: number, limit: number) => `${needed} emails and only ${left} of today's ${withCommas(limit)} ${left === 1 ? "is" : "are"} left`;

/** Under the reply box: that a reply to this many people won't be emailed, as fewer of the day's emails are left, of so many a day; null when it will be. */
export function tooFewLeft(needed: number, left: number, limit: number): string | null {
  if (left >= needed) return null;
  const why = left === 0 ? `Today's limit of ${withCommas(limit)} emails is used up.` : `This reply needs ${needsMore(needed, left, limit)}.`;
  return `${why} Your reply is saved, and you can send it again tomorrow.`;
}

/** The words of a reply that wasn't sent, which its line and its mark share; null for any other. */
export function notSentWords(delivery: Delivery | null): string | null {
  switch (delivery?.state) {
    case "failed":
      return "Not sent";
    case "limit": {
      const { left, cc, dayLimit } = delivery;
      const limit = dayLimit ?? DAILY_EMAIL_LIMIT;
      return left ? `Not sent: it needs ${needsMore(1 + cc.length, left, limit)}` : `Not sent: today's limit of ${withCommas(limit)} emails is used up`;
    }
    case "suspended":
      return "Not emailed: the customer was suspended";
    default:
      return null;
  }
}

/** What follows the address when the files went as links (#197), then when the email carried an upload link (#505). */
const withLinks = ({ asLinks, withUploadLink }: Delivery) => `${asLinks ? ", with its files as links" : ""}${withUploadLink ? ", with an upload link" : ""}`;

/** The mark's details, one line per person once it went. delivery: null for a reply that is never emailed. */
export function deliveryDetails(delivery: Delivery | null): Line[] {
  if (!delivery) return [{ look: "not_emailed", words: "Not emailed" }];
  if (delivery.state === "sending") return [{ look: "sending", words: "Sending" }];
  const notSent = notSentWords(delivery);
  if (notSent) return [{ look: delivery.state === "suspended" ? "not_emailed" : "failed", words: notSent }];
  const failed = failedOf(delivery);
  const same = (one: string) => (other: string) => one.toLowerCase() === other.toLowerCase();
  const sentTo = [delivery.to, ...delivery.cc];
  const how = withLinks(delivery);
  const people = [...sentTo, ...failed.filter((address) => !sentTo.some(same(address)))];
  return people.map((address) => {
    if (failed.some(same(address))) return { look: "failed", words: couldNot(address) };
    return delivery.delivered.some(same(address)) ? { look: "delivered", words: `Delivered to ${address}${how}` } : { look: "emailed", words: `Emailed to ${address}${how}` };
  });
}

/** The mark: failed when it failed for anyone, delivered only when it was to everyone. */
export function deliveryLook(delivery: Delivery | null): DeliveryLook {
  const looks = deliveryDetails(delivery).map(({ look }) => look);
  return looks.find((look) => look === "failed") ?? looks.find((look) => look !== "delivered") ?? "delivered";
}

/**
 * Whether the mail service may still tell something of a reply that went: each address has news of its own, so until all of them
 * failed (#418). Delivered isn't the last word: that address can still bounce.
 */
export const moreNewsToCome = (delivery: Delivery | null): boolean =>
  (delivery?.state === "sent" || delivery?.state === "bounced") && deliveryDetails(delivery).some(({ look }) => look !== "failed");

/** " and 2 CCs", for a toast. */
const andCcs = (count: number) => (count === 0 ? "" : ` and ${count} ${count === 1 ? "CC" : "CCs"}`);

/** What became of each public reply on a ticket, by message ID. */
export type Deliveries = Record<string, Delivery | null>;

/** key: another send of the same reply has a toast of its own, with its own five seconds. */
export type DeliveryToast = Line & { key: string };

/** The toasts for what changed: a reply that went, wasn't sent (again, after Send again), or couldn't be delivered. None for one that was delivered (owner, 27 Dec 2026). */
export function deliveryToasts(before: Deliveries, after: Deliveries): DeliveryToast[] {
  return Object.entries(after).flatMap(([id, delivery]) => {
    if (!delivery) return [];
    const known = before[id] ?? null;
    const toast = (look: DeliveryLook, words: string) => ({ look, words, key: `${id} ${delivery.attempt} ${words}` });
    if (delivery.state === "bounced") {
      const failed = failedOf(delivery).filter((address) => known?.state !== "bounced" || !failedOf(known).includes(address));
      if (failed.length === 0) return [];
      return [toast("failed", couldNot(new Intl.ListFormat("en-GB").format(failed)))];
    }
    if (delivery.state === "sending" || (delivery.state === known?.state && delivery.attempt === known.attempt)) return [];
    if (delivery.state === "sent") return [toast("emailed", `Emailed to ${delivery.to}${andCcs(delivery.cc.length)}${withLinks(delivery)}`)];
    return deliveryDetails(delivery).map(({ look, words }) => toast(look, words));
  });
}
