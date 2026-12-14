import type { CountryRegionCode } from "../db/country_stats_model";

// Older CLI releases assigned some aliases their own codes or a parent code.
const aliases: Record<string, string> = {
  "Cocos (Keeling) Islands": "COC",
  Galapagos: "EC-GAL",
  Reunion: "RE",
  "South Georgia & the South Sandwich Islands": "GS",
  "Wallis & Futuna": "WF",
};

export function normalizeRegionCodes(
  input: CountryRegionCode,
  regions: Record<string, { name: string }>,
): CountryRegionCode {
  const regionToCode = { ...input.regionToCode, ...aliases };
  const codeToRegion = { ...input.codeToRegion };
  for (const [code, { name }] of Object.entries(regions)) {
    regionToCode[name] = code;
    codeToRegion[code] = name;
  }
  for (const [code, name] of Object.entries(codeToRegion)) {
    if (regionToCode[name] !== code) delete codeToRegion[code];
  }
  return { regionToCode, codeToRegion };
}
