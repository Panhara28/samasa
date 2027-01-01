import { expect, test } from "@playwright/test";

// A search box kept in the address must keep every key, however fast it is typed, and still follow
// the address when a saved view or Clear all changes it.
test("the CI search keeps fast typing and follows Clear all", async ({ page }) => {
  await page.goto("/cis");
  const box = page.getByRole("textbox", { name: "Search CIs" });
  await box.click();
  await page.keyboard.type("pnh-srv");
  await expect(box).toHaveValue("pnh-srv");
  await expect(page).toHaveURL(/[?&]q=pnh-srv/);

  await page.getByRole("button", { name: "Clear all" }).click();
  await expect(box).toHaveValue("");
});
