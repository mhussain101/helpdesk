// What the browser tests share: signing up and in, onboarding, and reading the emails the app wrote.
import { expect, type Locator, type Page } from "@playwright/test";
import { existsSync, readdirSync } from "node:fs";
import path from "node:path";
import { readCapturedEmails } from "../src/lib/captured-emails";

export const password = "correct-horse-1";

/** A workspace's own address (#78): each works at its subdomain, locally <subdomain>.localhost:3000. */
export const site = (subdomain: string) => `http://${subdomain}.localhost:3000`;

/** Opens a path on the site the page is on now: page.goto("/…") would open the root site (Playwright's baseURL). */
export const openHere = (page: Page, path: string) => page.goto(new URL(path, page.url()).href);

/** Signs up a new owner with a fresh subdomain, and returns the subdomain. region: a line of the "Data region" menu, else the one selected (UK). */
export async function signUp(page: Page, email: string, withPassword = password, region?: "EU (Frankfurt)" | "UK (London)"): Promise<string> {
  // A fresh address each time: the app and its database outlive a single run.
  const subdomain = `smoke-${Math.random().toString(36).slice(2, 10)}`;
  await page.goto("/");
  await page.getByRole("link", { name: "Create your helpdesk" }).click();
  await page.getByLabel("Work email").fill(email);
  await page.getByLabel("Password").fill(withPassword);
  await page.getByLabel("Workspace name").fill("Smoke Test Co");
  await page.getByLabel("Subdomain").fill(subdomain);
  if (region) await page.getByLabel("Data region").selectOption(region);
  await page.getByRole("button", { name: "Create workspace" }).click();
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
  return subdomain;
}

/**
 * Text the person can see. Next keeps a page mounted, hidden, after leaving it, and an email field there can still hold
 * the address the new page shows, so a plain getByText may find it twice.
 */
export const shown = (page: Page, text: string) => page.getByText(text).filter({ visible: true });

/** The verification link from the email captured for this address. */
export async function linkFor(email: string): Promise<string> {
  await expect.poll(async () => (await readCapturedEmails()).some((m) => m.to === email)).toBe(true);
  const mail = (await readCapturedEmails()).filter((m) => m.to === email).at(-1)!;
  return mail.text.match(/https?:\/\/\S+/)![0];
}

/** One region's workspace databases: locally each is a PGlite folder in .data/workspaces (#75), UK's in workspaces-uk (#94). */
export function databasesIn(region: "eu" | "uk"): string[] {
  const dir = path.join(process.cwd(), ".data", region === "uk" ? "workspaces-uk" : "workspaces");
  return existsSync(dir) ? readdirSync(dir).sort() : [];
}

/** Every region's workspace databases. */
export const workspaceDatabases = () => [...databasesIn("eu"), ...databasesIn("uk")];

/** A computed style of the element, e.g. "rgb(18, 16, 25)" for a colour. */
export const style = (element: Locator, property: "color" | "backgroundColor" | "borderTopColor" | "boxShadow" | "fontFamily") =>
  element.evaluate((e, p) => getComputedStyle(e)[p], property);

/** Opens the avatar menu (#80), where the workspace, "Your details", "Your recent sign-ins" and "Sign out" are: More on a phone. */
export async function openAccountMenu(page: Page) {
  // Only one of the two is on screen at a time; the other is hidden from the page.
  await page.getByRole("button", { name: /^Your account: / }).or(page.getByRole("button", { name: "More" })).click();
  await expect(page.getByRole("menu", { name: "Your account" })).toBeVisible();
}

/** Signs out from the inbox, through the avatar menu. */
export async function signOutFromInbox(page: Page) {
  await openAccountMenu(page);
  await page.getByRole("menuitem", { name: "Sign out" }).click();
}

/** The inbox is open, in this workspace: its name is in the avatar menu. */
export async function expectInboxOf(page: Page, workspace: string) {
  await expect(page.getByRole("heading", { level: 1, name: "Inbox" })).toBeVisible();
  await openAccountMenu(page);
  await expect(page.getByText(workspace, { exact: true })).toBeVisible();
  await page.keyboard.press("Escape");
}

export async function signIn(page: Page, email: string, withPassword = password) {
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(withPassword);
  await page.getByRole("button", { name: "Sign in" }).click();
}

/** The sample ticket every new workspace starts with (#90): #1, from "Sample customer". */
export const sampleSubject = "SAMPLE: Unable to sign in after a password reset";

/** "Reply to a sample ticket" (#90): the sheet the inbox opens once, straight after the owner's onboarding. */
export const sampleSheet = (page: Page) => page.getByRole("dialog", { name: "Reply to a sample ticket" });

/** Shuts that sheet with Close at its foot, which changes nothing. */
export async function closeSampleSheet(page: Page) {
  await sampleSheet(page).getByRole("button", { name: "Close" }).last().click();
  await expect(sampleSheet(page)).toHaveCount(0);
}

/**
 * Onboarding (#77): the steps a newly verified owner goes through, from the first one, to the inbox. It opens with
 * "Reply to a sample ticket" (#90), which is shut here unless `sample` is "open".
 */
export async function onboard(page: Page, sample: "close" | "open" = "close") {
  await expect(page).toHaveURL(/\/onboarding\/name$/);
  await page.getByLabel("First name").fill("Priya");
  await page.getByLabel("Surname").fill("Shah");
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await page.getByRole("button", { name: "Skip" }).click();
  await page.getByRole("radio", { name: "2–5" }).check();
  await page.getByRole("button", { name: "Go to your inbox" }).click();
  await expect(page).toHaveURL(/\/inbox$/);
  await expect(sampleSheet(page)).toBeVisible();
  if (sample === "close") await closeSampleSheet(page);
}

/** Opens the verification link in the browser that signed up, which signs it in at its subdomain, then onboards. */
export async function verify(page: Page, link: string, sample: "close" | "open" = "close") {
  await page.goto(link);
  await onboard(page, sample);
}

/** The phone field shows the country as its flag, really drawn, and its code. */
export async function expectCountryShown(on: Page | Locator, country: string, code: string) {
  await expect(on.getByText(code, { exact: true })).toBeVisible();
  const flag = on.locator(`img[src="/flags/${country}.svg"]`);
  await expect(flag).toBeVisible();
  await expect.poll(() => flag.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
}

/** The open ticket's toasts (#250), empty when there are none; by role too, which leaves out a page that Next keeps hidden. */
export const toastsOn = (page: Page) => page.getByRole("status").and(page.locator("[data-toasts]"));
