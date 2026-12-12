import { getCountryData } from "../../db/country_stats";
import { getUnitedStatesData } from "../../db/united_states";

/** Living species counts keyed by the map feature's `mdd_code`. */
export type CountryDiversityStats = Record<string, number>;

/** A zero count links to an extinct-only list. A missing key means no country page. */
function buildCountryDiversityStats(): CountryDiversityStats {
  const data = getCountryData();
  const countryDiversityMap: CountryDiversityStats = {};

  for (const countryCode in data) {
    const country = data[countryCode];
    if (country.totalLivingSpecies > 0 || country.totalExtinctSpecies > 0) {
      countryDiversityMap[countryCode] = country.totalLivingSpecies;
    }
  }

  return countryDiversityMap;
}

/**
 * Build a map keyed by state abbreviation to total living species count.
 */
function buildUnitedStatesDiversityStats(): CountryDiversityStats {
  const data = getUnitedStatesData();
  const stateDiversityMap: CountryDiversityStats = {};

  for (const stateCode in data) {
    const state = data[stateCode];
    const totalSpecies = state.totalLivingSpecies;
    if (totalSpecies > 0) {
      stateDiversityMap[stateCode] = totalSpecies;
    }
  }

  return stateDiversityMap;
}

/**
 * Convenience helper that serializes the ISO code keyed diversity map to JSON.
 * Useful when embedding data as an attribute (e.g. in a custom element) to avoid
 * hydration timing issues.
 *
 * @returns {string} JSON string representation of country diversity stats keyed by ISO code.
 */
function getCountryDiversityJson(): string {
  return JSON.stringify(buildCountryDiversityStats());
}

/**
 * Parse a JSON string previously created by getCountryDiversityJson back into
 * a CountryDiversityStats object.
 *
 * @param {string} jsonString - JSON produced by getCountryDiversityJson (or equivalent shape)
 * @returns {CountryDiversityStats} CountryDiversityStats object
 */
function jsonToCountryDiversityMap(jsonString: string): CountryDiversityStats {
  return JSON.parse(jsonString);
}

export {
  buildCountryDiversityStats,
  buildUnitedStatesDiversityStats,
  getCountryDiversityJson,
  jsonToCountryDiversityMap,
};
