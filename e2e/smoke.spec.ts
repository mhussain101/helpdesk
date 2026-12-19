// The Release 0 promise, clicked through in a real browser:
// sign up → empty inbox → sign out → sign in → inbox again.
import { expect, test } from "@playwright/test";

test("a new owner can sign up, sign out and sign back in", async ({ page }) => {
  const email = `owner-${Date.now()}@example.com`;
  const password = "correct-horse-1";

  await page.goto("/");
  await page.getByRole("link", { name: "Create your helpdesk" }).click();

  await page.getByLabel("Work email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByLabel("Workspace name").fill("Smoke Test Co");
  await page.getByRole("button", { name: "Create workspace" }).click();

  await expect(page).toHaveURL(/\/inbox$/);
  await expect(page.getByText("Smoke Test Co")).toBeVisible();
  await expect(page.getByText("No tickets yet.")).toBeVisible();

  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/sign-in$/);

  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/inbox$/);
  await expect(page.getByText("Smoke Test Co")).toBeVisible();
});

test("the inbox sends signed-out visitors to sign in", async ({ page }) => {
  await page.goto("/inbox");
  await expect(page).toHaveURL(/\/sign-in$/);
});
