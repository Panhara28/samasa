import { expect, test } from "@playwright/test";

// The app's main flow: add a CI, edit it, and find it again after a reload. Each test gets a fresh
// browser, so the demo data starts the same every time.
test("create a CI, edit it, and find it after a reload", async ({ page }) => {
  const name = "e2e-srv-001";

  await page.goto("/cis");
  await page.getByRole("button", { name: "Add CI" }).first().click();
  const form = page.getByRole("dialog", { name: "Add configuration item" });
  await expect(form).toBeVisible();

  // The form refuses a bad IP address and says why.
  await form.getByLabel("Name").fill(name);
  await form.getByLabel("IP address").fill("10.0.0.300");
  await form.getByLabel("Location").fill("E2E Lab");
  await form.getByRole("button", { name: "Create CI" }).click();
  await expect(form.getByText("Enter a valid IPv4 address")).toBeVisible();

  await form.getByLabel("IP address").fill("10.0.0.42");
  // The default type, Physical Server, has required attributes of its own.
  await expect(form.getByText("Serial number is required")).toBeVisible();
  await form.getByLabel("Serial number").fill("SN-E2E-001");
  await form.getByRole("combobox", { name: "Model" }).click();
  await page.getByRole("option", { name: "Dell PowerEdge R760" }).click();
  await form.getByLabel("CPU cores").fill("16");
  await form.getByLabel("RAM (GB)").fill("64");
  await form.getByRole("button", { name: "Create CI" }).click();

  // Creating opens the new CI's page.
  await expect(page).toHaveURL(/\/cis\/CI-\d+$/);
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
  await expect(page.getByText("10.0.0.42").first()).toBeVisible();
  await expect(page.getByText("E2E Lab").first()).toBeVisible();

  // Edit the location.
  await page.getByRole("button", { name: "Edit" }).click();
  const edit = page.getByRole("dialog", { name: `Edit ${name}` });
  await expect(edit).toBeVisible();
  await edit.getByLabel("Location").fill("E2E Lab 2");
  await edit.getByRole("button", { name: "Save changes" }).click();
  await expect(edit).toBeHidden();
  await expect(page.getByText("E2E Lab 2").first()).toBeVisible();

  // The CI survives a reload (it is saved in the browser) and the list finds it.
  const url = page.url();
  await page.reload();
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
  await expect(page.getByText("E2E Lab 2").first()).toBeVisible();
  await page.goto(`/cis?q=${name}`);
  await page.getByRole("row", { name: new RegExp(name) }).click();
  await expect(page).toHaveURL(url);
});
