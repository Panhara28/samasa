import { expect, test } from "@playwright/test";

// Our exports put a ' before values a spreadsheet would run as formulas. Importing such a file gives
// the values back as they were.
test("re-importing a guarded value drops the export's leading quote", async ({ page }) => {
  await page.goto("/import-export");
  const csv = [
    "Hostname,CI Type,State,Env,Responsible,Site,IP",
    "'-edge-01,Physical Server,Active,Prod,Sokha Chan,Phnom Penh DC1,10.10.8.21",
    "O'Brien-box,Physical Server,Active,Prod,Sokha Chan,Phnom Penh DC1,10.10.8.22",
  ].join("\n");
  await page
    .locator('input[type="file"]')
    .setInputFiles({ name: "export.csv", mimeType: "text/csv", buffer: Buffer.from(csv) });
  await page.getByRole("button", { name: "Check the data" }).click();
  await expect(page.getByText("2 ready")).toBeVisible();
  await expect(page.getByText("-edge-01", { exact: true })).toBeVisible();
  await expect(page.getByText("'-edge-01", { exact: true })).toHaveCount(0);
  // A quote that is part of the value stays.
  await expect(page.getByText("O'Brien-box", { exact: true })).toBeVisible();
});
