import { expect, test } from "@playwright/test";

test("dashboard loads with a page title", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("h1").first()).toBeVisible();
});

test("command palette opens with the keyboard", async ({ page }) => {
  await page.goto("/");
  await page.locator("h1").first().waitFor();
  await page.keyboard.press("ControlOrMeta+k");
  await expect(page.getByRole("dialog", { name: "Search" })).toBeVisible();
});

test("the CI list page renders", async ({ page }) => {
  await page.goto("/cis");
  await expect(page.locator("h1").first()).toBeVisible();
  await expect(page.getByRole("table").first()).toBeVisible();
});
