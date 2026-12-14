import { expect, test } from "@playwright/test";

test("diversity summaries separate counts, including optional extinct species", async ({ page }) => {
  await page.goto("/country/US/TX");
  await expect(page.getByText(/The state's mammalian diversity/)).toHaveText(
    /^The state's mammalian diversity consists of \d+ living species in \d+ orders, \d+ families, and \d+ genera\.$/,
  );

  await page.goto("/country/AU");
  await expect(page.getByText(/The country's mammalian diversity/)).toHaveText(
    /^The country's mammalian diversity consists of \d+ living and \d+ extinct species in \d+ orders, \d+ families, and \d+ genera\.$/,
  );
});

test("citations separate titles, journals, volumes, publishers and links", async ({ page }) => {
  await page.goto("/resources");
  const citations = page.locator(".citation-content");
  await expect(citations.filter({ hasText: "Journal of Biogeography" })).toContainText(
    "authorities. Journal of Biogeography 49",
  );
  await expect(citations.filter({ hasText: "Cornell University Press" })).toContainText(
    /mammalian species\. British Museum .* Cornell University Press\. https:\/\//,
  );
});
