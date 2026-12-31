import { expect, test } from "@playwright/test";

// A session that names a user the data no longer has goes to sign-in, not in as the first user.
test("a deleted user is sent to sign-in, and can sign in again", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem(
      "cmdb-demo-session",
      JSON.stringify({ state: { userId: "U-GONE", tenantId: "all" }, version: 1 }),
    );
  });
  await page.goto("/");

  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  // The app itself is not shown.
  await expect(page.locator("#main")).toHaveCount(0);

  await page.getByRole("button", { name: /Sokha Chan/ }).click();
  await expect(page.getByRole("heading", { name: "Sign in" })).toHaveCount(0);
  await expect(page.locator("#main")).toBeVisible();
});
