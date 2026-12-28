// What the screen says became of a public reply's email (#250, docs/DESIGN.md "Emailing a reply"): the mark by its time,
// the mark's details, the line under one that wasn't sent, and the toasts. Without workspace-mail.ts, as it runs in the browser.
import { DAILY_EMAIL_LIMIT } from "./daily-limit";
import type { Delivery } from "./workspace-mail";

/** How the mark, or one line of its details, is drawn. */
export type DeliveryLook = "sending" | "emailed" | "delivered" | "failed" | "not_emailed";
type Line = { look: DeliveryLook; words: string };

const couldNot = (addresses: string) => `Couldn't be delivered to ${addresses}`;

/** The addresses that failed. One that bounced before #190 names none: it was for one address. */
const failedOf = ({ state, to, failed }: Delivery) => (state === "bounced" && failed.length === 0 ? [to] : failed);

/** The words of a reply that wasn't sent, which its line and its mark share; null for any other. */
export function notSentWords(delivery: Delivery | null): string | null {
  switch (delivery?.state) {
    case "failed":
      return "Not sent";
    case "limit":
      return `Not sent: today's limit of ${DAILY_EMAIL_LIMIT} emails is used up`;
    case "suspended":
      return "Not emailed: the customer was suspended";
    default:
      return null;
  }
}

/** The mark's details, one line per person once it went. delivery: null for a reply that is never emailed. */
export function deliveryDetails(delivery: Delivery | null): Line[] {
  if (!delivery) return [{ look: "not_emailed", words: "Not emailed" }];
  if (delivery.state === "sending") return [{ look: "sending", words: "Sending" }];
  const notSent = notSentWords(delivery);
  if (notSent) return [{ look: delivery.state === "suspended" ? "not_emailed" : "failed", words: notSent }];
  const failed = failedOf(delivery);
  const same = (one: string) => (other: string) => one.toLowerCase() === other.toLowerCase();
  const people = [delivery.to, ...failed.filter((address) => !same(address)(delivery.to))];
  return people.map((address) => {
    if (failed.some(same(address))) return { look: "failed", words: couldNot(address) };
    return delivery.delivered.some(same(address)) ? { look: "delivered", words: `Delivered to ${address}` } : { look: "emailed", words: `Emailed to ${address}` };
  });
}

/** The mark: failed when it failed for anyone, delivered only when it was to everyone. */
export function deliveryLook(delivery: Delivery | null): DeliveryLook {
  const looks = deliveryDetails(delivery).map(({ look }) => look);
  return looks.find((look) => look === "failed") ?? looks.find((look) => look !== "delivered") ?? "delivered";
}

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
    if (delivery.state === "sent") return [toast("emailed", `Emailed to ${delivery.to}`)];
    return deliveryDetails(delivery).map(({ look, words }) => toast(look, words));
  });
}
