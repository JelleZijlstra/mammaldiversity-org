import { test, expect } from "@playwright/test";
import {
  cleanTaxonData,
  createAutoLinkedTextParts,
  createAuthorityCitation,
  createStructuredTypeLocality,
  createSynonymName,
  formatValidityStatus,
  isItalicText,
  shouldSeparateSynonymAuthorityWithColon,
} from "../src/libs/taxon";

test("validity labels preserve distinct name categories", () => {
  expect(formatValidityStatus("name_combination")).toBe("name combination");
  for (const value of ["misspelling", "reranking", "synonym", "species"]) {
    expect(formatValidityStatus(value)).toBe(value);
  }
  expect(formatValidityStatus()).toBe("");
});

test("a species account counts scientific names, including the accepted name", async ({ page }) => {
  await page.goto("/taxon/1000003");
  await expect(page.getByRole("heading", { name: "Scientific names", exact: true })).toBeVisible();
  const count = await page.locator("button [data-pagefind-weight='5']").count();
  expect(count).toBeGreaterThan(0);
  await expect(
    page.getByText(`Total: ${count} scientific ${count === 1 ? "name" : "names"}`, { exact: true }),
  ).toBeVisible();
});

test("cleanTaxonData", () => {
  expect(cleanTaxonData("Mammalia|Rodentia")).toBe("Mammalia · Rodentia");
  expect(cleanTaxonData("Mammalia")).toBe("Mammalia");
});

test("createAutoLinkedTextParts", () => {
  expect(createAutoLinkedTextParts("doi:10.1206/3780.2")).toEqual([
    {
      text: "doi:10.1206/3780.2",
      url: "https://doi.org/10.1206/3780.2",
    },
  ]);
  expect(createAutoLinkedTextParts("see a#59343")).toEqual([
    { text: "see " },
    { text: "a#59343", url: "https://hesperomys.com/a/59343" },
  ]);
  expect(createAutoLinkedTextParts("doi:10.1206/3780.2.")).toEqual([
    {
      text: "doi:10.1206/3780.2",
      url: "https://doi.org/10.1206/3780.2",
    },
    { text: "." },
  ]);
});

test("createSynonymName", () => {
  expect(createSynonymName("Mammalia", "Mus", "Mus musculus")).toBe(
    "Mus musculus",
  );
  expect(createSynonymName("Mammalia", "Mus")).toBe("Mus Mammalia");
});

test("synonym authority citation formatting", () => {
  expect(createAuthorityCitation("G. K. Shaw", 1799, false)).toBe(
    "G. K. Shaw, 1799",
  );
  expect(shouldSeparateSynonymAuthorityWithColon("name_combination")).toBe(
    true,
  );
  expect(
    shouldSeparateSynonymAuthorityWithColon("incorrect_subsequent_spelling"),
  ).toBe(true);
  expect(
    shouldSeparateSynonymAuthorityWithColon("name_combination | nomen_nudum"),
  ).toBe(true);
  expect(shouldSeparateSynonymAuthorityWithColon("variant")).toBe(true);
  expect(shouldSeparateSynonymAuthorityWithColon("unjustified_emendation")).toBe(
    true,
  );
  expect(shouldSeparateSynonymAuthorityWithColon("misidentification")).toBe(
    true,
  );
  expect(shouldSeparateSynonymAuthorityWithColon("justified_emendation")).toBe(
    true,
  );
  expect(shouldSeparateSynonymAuthorityWithColon("mandatory_change")).toBe(true);
  expect(shouldSeparateSynonymAuthorityWithColon("available")).toBe(false);
  expect(shouldSeparateSynonymAuthorityWithColon("")).toBe(false);
});

test("createStructuredTypeLocality", () => {
  expect(
    createStructuredTypeLocality("Canada", "Alberta", "NA", "50", "-110"),
  ).toBe("Canada: Alberta: 50°N, 110°W.");
  expect(
    createStructuredTypeLocality(
      "Canada",
      "Alberta",
      "NA",
      "50.5",
      "-110.25",
    ),
  ).toBe("Canada: Alberta: 50°30′N, 110°15′W.");
  expect(
    createStructuredTypeLocality(
      "Canada",
      "Alberta",
      "NA",
      "50.50833333333333",
      "-110.25833333333334",
    ),
  ).toBe("Canada: Alberta: 50°30′30″N, 110°15′30″W.");
  expect(createStructuredTypeLocality("Canada", "", "", "", "")).toBe(
    "Canada.",
  );
  expect(createStructuredTypeLocality("NA", "NA", "NA", "NA", "NA")).toBe("");
});

test("Italic text detection", () => {
  expect(isItalicText("_G. Mus_")).toBe(true);
  expect(isItalicText("_Mus_")).toBe(true);
  expect(isItalicText("Mus")).toBe(false);
  expect(isItalicText("_M. Mus_")).toBe(true);
  expect(isItalicText("Test _G. word_ have italic")).toBe(true);
  expect(isItalicText("not italic_")).toBe(false);
});

// Steps through a species page's MIL carousel, returning each image's badge
// text ("" when the image has no badge).
async function collectHybridBadges(page: import("@playwright/test").Page) {
  // Clicks before the Preact island hydrates are lost.
  await page.locator("astro-island:not([ssr]) .mil-images").waitFor();
  const carousel = page.locator(".mil-images");
  const counter = carousel.locator("span", { hasText: /^\d+ \/ \d+$/ });
  const total = Number((await counter.innerText()).split("/")[1].trim());
  const badges: string[] = [];
  for (let i = 1; i <= total; i++) {
    await expect(counter).toHaveText(`${i} / ${total}`);
    const badge = carousel.locator("[data-hybrid-badge]");
    badges.push((await badge.count()) > 0 ? await badge.innerText() : "");
    if (i < total) await carousel.getByLabel("Next image").click();
  }
  return badges;
}

test("species page labels a cross hybrid and links the other parent", async ({ page }) => {
  await page.goto("/taxon/1005936"); // Ursus maritimus
  const badges = await collectHybridBadges(page);
  // Crosses come after the species' own images.
  expect(badges.at(-1)).toBe("Hybrid");
  expect(badges.slice(0, -1).every((b) => b === "")).toBe(true);

  const carousel = page.locator(".mil-images");
  await expect(carousel).toContainText("Hybrid:");
  await expect(carousel).toContainText("Includes 1 hybrid image.");
  await expect(carousel.locator('a[href="/taxon/1005935"]')).toHaveText("Ursus arctos");
  await expect(carousel.locator('a[href="/taxon/1005936"]')).toHaveCount(0);
});

test("species page labels a possible hybrid", async ({ page }) => {
  await page.goto("/taxon/1005824"); // Martes zibellina
  const badges = await collectHybridBadges(page);
  expect(badges.filter((b) => b === "Possible hybrid").length).toBe(4);
});

test("domestic breed ancestry is not labelled", async ({ page }) => {
  await page.goto("/taxon/1006267"); // Bos taurus
  const badges = await collectHybridBadges(page);
  expect(badges.every((b) => b === "")).toBe(true);
});

test("domesticated species show text instead of a distribution map", async ({ page }) => {
  await page.goto("/taxon/1005985");
  await expect(
    page.locator("p", { hasText: /^\s*Domesticated\s*$/ }).last(),
  ).toBeVisible();
  await expect(page.getByText("Map source")).toHaveCount(0);
  await expect(page.locator(".maplibregl-map, .leaflet-container")).toHaveCount(0);
});
