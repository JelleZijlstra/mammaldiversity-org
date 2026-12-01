/**
 * Pure utility functions for country/map data.
 * No JSON imports — safe for Node ESM (Playwright).
 */
import { feature } from "topojson-client";

/** TopoJSON object that holds the MDD regions in /map/mdd-regions.topo.json. */
export const MDD_REGIONS_OBJECT = "regions";

/** The MDD region map built by scripts/build-mdd-map.ts. */
export const MDD_REGIONS_MAP_URL = "/map/mdd-regions.topo.json";

/**
 * Checks if the input is a GeoJSON FeatureCollection.
 *
 * @param input - The input to check.
 * @returns True if the input is a GeoJSON FeatureCollection, false otherwise.
 */
export function isFeatureCollection(
  input: any,
): input is GeoJSON.FeatureCollection<
  GeoJSON.Geometry,
  GeoJSON.GeoJsonProperties
> {
  return (
    input && input.type === "FeatureCollection" && Array.isArray(input.features)
  );
}

/**
 * Converts the MDD region TopoJSON to a GeoJSON FeatureCollection.
 *
 * Every feature carries `mdd_code` (the MDD region code used in
 * country_stats.json) and `name`. Point features with `marker: true` keep
 * small islands visible at world scale.
 *
 * @param topoData - The TopoJSON data to convert.
 * @returns The converted GeoJSON FeatureCollection.
 */
export function convertTopoToGeoJson(topoData: any): GeoJSON.FeatureCollection {
  const result = feature(topoData, topoData.objects[MDD_REGIONS_OBJECT]) as unknown;

  if (!isFeatureCollection(result)) {
    throw new Error(
      `Expected '${MDD_REGIONS_OBJECT}' TopoJSON object to convert to a FeatureCollection.`,
    );
  }

  return result;
}

/**
 * Converts US TopoJSON data to GeoJSON FeatureCollection.
 *
 * @param topoData - The US TopoJSON data to convert.
 * @returns The converted GeoJSON FeatureCollection.
 */
export function convertUSTopoToGeoJson(
  topoData: any,
): GeoJSON.FeatureCollection {
  const topoObj = topoData.objects.states || topoData.objects.data;
  const result = feature(topoData, topoObj) as unknown;

  if (!isFeatureCollection(result)) {
    throw new Error(
      "Expected 'states' or 'data' TopoJSON object to convert to a FeatureCollection.",
    );
  }

  return result as GeoJSON.FeatureCollection;
}
