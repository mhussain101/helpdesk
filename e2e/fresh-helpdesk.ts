// The driver for a fresh helpdesk (#459): what a test starts from. Where a helper goes: docs/test-scripts/README.md.
import type { Page } from "@playwright/test";
import { linkFor, signUp, verify } from "./helpers";

/**
 * Signs up a new owner, Priya Shah of Smoke Test Co, through the real screens, and leaves them in the inbox of their helpdesk, with
 * only the sample ticket, #1. owner: what their email address starts with. width: the window's, which decides what fits beside the list.
 * Gives their email address, and the helpdesk's subdomain and own email address.
 */
export async function startHelpdesk(page: Page, { owner, width }: { owner: string; width: number }) {
  const email = `${owner}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}@example.com`;
  await page.setViewportSize({ width, height: 900 });
  const subdomain = await signUp(page, email);
  await verify(page, await linkFor(email));
  return { email, subdomain, address: `${subdomain}@mail.chatnow.help` };
}
