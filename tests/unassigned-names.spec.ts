import { expect, test } from "@playwright/test";

test("unassigned names have linked IDs, adjacent family and genus, and both statuses", async ({ page }) => {
  await page.goto("/explore/synonyms/");
  const table = page.getByRole("table", { name: "Unassigned scientific names" });
  await expect(table.getByRole("columnheader")).toHaveText([
    "Name ID", "Hesperomys ID", "Family", "Genus", "Root name",
    "Author", "Year", "Validity", "Nomenclatural status",
  ]);
  const rows = table.locator("tbody tr");
  await expect(rows).toHaveCount(50);
  const cells = rows.first().getByRole("cell");
  const link = cells.nth(1).getByRole("link");
  const id = await link.innerText();
  expect(id).toMatch(/^[1-9]\d*$/);
  await expect(link).toHaveAttribute("href", `https://hesperomys.com/n/${id}`);
  await expect(cells.nth(3).locator("i")).toHaveText(/\w+/);
  for (const index of [7, 8]) {
    await expect(cells.nth(index)).toHaveText(/\S/);
    await expect(cells.nth(index)).not.toContainText("_");
  }
});

test("unassigned family and genus use plain em dashes", async ({ page }) => {
  await page.goto("/explore/synonyms/10/");
  const rows = page.locator("tbody tr");
  for (const column of [3, 4]) {
    const cells = rows.locator(`td:nth-child(${column})`);
    await expect(cells.filter({ hasText: /^—$/ }).first()).toBeVisible();
    await expect(cells.filter({ hasText: /incertae[_ ]sedis/ })).toHaveCount(0);
    await expect(cells.locator("i").filter({ hasText: "—" })).toHaveCount(0);
  }
});

test("unassigned names paginate using static paths", async ({ page }) => {
  await page.goto("/explore/synonyms/");
  const nav = page.getByRole("navigation", { name: "Scientific name pages" });
  const ids = page.locator("tbody tr td:first-child");
  const firstPage = await ids.allTextContents();
  await nav.getByRole("link", { name: "Next »" }).click();
  await expect(page).toHaveURL(/\/explore\/synonyms\/2\/?$/);
  await expect(nav.locator('[aria-current="page"]')).toHaveText("2");
  await expect(ids).toHaveCount(50);
  expect(await ids.allTextContents()).not.toEqual(firstPage);
  await nav.getByRole("link", { name: "« Previous" }).click();
  await expect(ids).toHaveText(firstPage);
  await nav.getByRole("link", { name: "2", exact: true }).click();
  await expect(page).toHaveURL(/\/explore\/synonyms\/2\/?$/);
});
