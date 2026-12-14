import type { MddData } from "../db/mdd_model";
import type { CountryMDDStats } from "../db/country_stats_model";
import type { CountryRegionCode } from "../db/country_stats_model";
import { test, expect } from "@playwright/test";
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "fs";
import { execFileSync } from "node:child_process";
import { join } from "path";
import { fileURLToPath } from "url";

const __dirname = fileURLToPath(new URL(".", import.meta.url));

const TEST_PATH = join(__dirname, "../db/data/test.json");
const MDD_PATH = join(__dirname, "../db/data/mdd.json");
const COUNTRY_STATS_PATH = join(__dirname, "../db/data/test_country_stats.json");
const COUNTRY_REGION_CODE_PATH = join(__dirname, "../db/data/country_region_code.json");


function getSpeciesDataPath(): string {
  return existsSync(TEST_PATH) ? TEST_PATH : MDD_PATH;
}

function parseMDDJson(): MddData {
  const rawData = readFileSync(getSpeciesDataPath(), "utf8");
  return JSON.parse(rawData) as MddData;
}

function parseCountryStatsJson(): CountryMDDStats {
  const rawData = readFileSync(COUNTRY_STATS_PATH, "utf8");
  return JSON.parse(rawData) as CountryMDDStats;
}

function parseCountryRegionCodeJson(): CountryRegionCode {
  const rawData = readFileSync(COUNTRY_REGION_CODE_PATH, "utf8");
  return JSON.parse(rawData) as CountryRegionCode;
}

test("MDD data is valid JSON", () => {
  const jsonData = parseMDDJson();
  expect(jsonData).not.toBeNull();
  expect(jsonData.data.length).toBe(50);
});

test("Country stats data is valid JSON", () => {
  const jsonData = parseCountryStatsJson();
  expect(jsonData).not.toBeNull();
  expect(jsonData.totalCountries).toBe(243);
  expect(jsonData.countryData).toBeDefined();
  expect(Object.keys(jsonData.countryData).length).toBe(243);
});

test("Country region code data is valid JSON", () => {
  const jsonData = parseCountryRegionCodeJson();
  expect(jsonData).not.toBeNull();
  expect(jsonData.regionToCode).toBeDefined();
  expect(jsonData.codeToRegion).toBeDefined();
});

test("older CLI data gains island codes without creating empty country pages", ({}, testInfo) => {
  const cwd = testInfo.outputPath("outlying");
  const data = join(cwd, "db", "data");
  mkdirSync(data, { recursive: true });
  copyFileSync(join(__dirname, "../db/data/mdd_map_regions.json"), join(data, "mdd_map_regions.json"));
  const write = (file: string, value: unknown) => writeFileSync(join(data, file), JSON.stringify(value));
  write("country_region_code.json", {
    regionToCode: { "British Indian Ocean Territory": "IO", "Galápagos Islands": "EC", Reunion: "REU" },
    codeToRegion: { IO: "British Indian Ocean Territory", EC: "Galápagos Islands", REU: "Reunion" },
  });
  write("country_stats.json", { domesticated: [], widespread: [] });
  write("mdd.json", {
    data: [{
      mddId: 123,
      speciesData: {
        countryDistribution: "Navassa Island|Svalbard?|Chagos Archipelago|British Indian Ocean Territory?|Navassa Island?",
        extinct: 1, taxonOrder: "Example", family: "Example", genus: "Example",
      },
    }],
  });
  execFileSync("bun", [join(__dirname, "../scripts/normalize-region-data.ts")], { cwd });
  const stats: CountryMDDStats = JSON.parse(readFileSync(join(data, "country_stats.json"), "utf8"));
  expect(stats.totalCountries).toBe(3);
  expect(Object.keys(stats.countryData).sort()).toEqual(["IO", "NO-21", "UM-76"]);
  expect(stats.countryData.IO.name).toBe("Chagos Archipelago");
  expect(stats.countryData["UM-76"].totalExtinctSpecies).toBe(1);
  expect(stats.countryData["NO-21"].speciesList).toEqual(["123?"]);
  const registry: CountryRegionCode = JSON.parse(readFileSync(join(data, "country_region_code.json"), "utf8"));
  expect(stats.countryData.IO.speciesList).toEqual(["123"]);
  expect(registry.regionToCode["Galápagos Islands"]).toBe("EC-GAL");
  expect(registry.codeToRegion.EC).toBe("Ecuador");
  expect(registry.regionToCode.Reunion).toBe("RE");
  expect(registry.codeToRegion.REU).toBeUndefined();
  expect(registry.regionToCode["Wake Island"]).toBe("UM-79");
  expect(registry.codeToRegion["UM-79"]).toBe("Wake Island");
});
