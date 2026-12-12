/**
 * Utilities for constructing country-level mammal diversity statistics used by
 * multiple visualization components (e.g. choropleth maps, Google GeoChart, tables).
 *
 * Data source pipeline:
 *   db/data/country_stats.json  ->  getCountryData()  -> aggregation helpers here
 *
 * Lookup strategy:
 *   By MDD region code — matched against the `mdd_code` property in map features.
 */

import { getCountryData } from "../../db/country_stats";
import { getUnitedStatesData } from "../../db/united_states";

/**
 * Map of a country identifier to number of living species recorded.
 * The key is an MDD region code (e.g. "US", "FR").
 */
export type CountryDiversityStats = Record<string, number>;

/**
 * Build a map keyed by MDD region code to total living species count.
 * A zero count keeps the link to a region with only extinct species.
 *
 * @returns {CountryDiversityStats} A map where keys are MDD region codes and values are the total number of living species.
 */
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
