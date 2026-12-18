import { expect, test } from "@playwright/test";

// The Guide tutorial promises three deliberate errors: an invalid IP, a missing name and an unknown type.
test("the import sample loads with only its three deliberate errors", async ({ page }) => {
  await page.goto("/import-export");
  await page.getByRole("button", { name: "Try sample data" }).click();
  await page.getByRole("button", { name: "Check the data" }).click();
  await expect(page.getByText("3 ready")).toBeVisible();
  await expect(page.getByText("3 with errors")).toBeVisible();
  await expect(page.getByText("Not a valid IPv4 address")).toBeVisible();
  await expect(page.getByText("Name is required")).toBeVisible();
  await expect(page.getByText("Unknown CI type")).toBeVisible();
});
