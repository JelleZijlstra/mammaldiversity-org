import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  splitCountryDistribution,
  countryListToJson,
  jsonToCountryList,
  countryNameToCode,
  countryNamesToCodes,
} from "../src/libs/species_map";
import { convertTopoToGeoJson } from "../src/libs/country_utils";

test("splitCountryDistribution with NA", () => {
  expect(splitCountryDistribution("NA")).toEqual(
    expect.objectContaining({
      known: [],
      predicted: [],
    })
  );
});

test("splitCountryDistribution", () => {
  expect(splitCountryDistribution("Indonesia|United States")).toEqual(
    expect.objectContaining({
      known: ["Indonesia", "United States"],
      predicted: [],
    })
  );
});

test("splitCountryDistribution keeps MDD region names", () => {
  expect(splitCountryDistribution("France|French Guiana?")).toEqual({
    known: ["France"],
    predicted: ["French Guiana"],
  });
});

test("countryListToJson", () => {
  expect(
    countryListToJson({ known: ["Indonesia", "United States of America"], predicted: [] })
  ).toEqual('{"known":["Indonesia","United States of America"],"predicted":[]}');
});

test("country distributions resolve to MDD country codes", () => {
  expect(countryNameToCode("Russia")).toBe("RU");
  expect(countryNameToCode("United States of America")).toBe("US");
  expect(countryNameToCode("Andaman and Nicobar Islands")).toBe("IN-ANI");
  expect(countryNameToCode("Galápagos Islands")).toBe("EC-GAL");
  expect(countryNameToCode("French Guiana")).toBe("GF");
  expect(countryNameToCode("Azores")).toBe("AZO");
  expect(countryNameToCode("United Kingdom")).toBe("GB");
  expect(countryNameToCode("Netherlands")).toBe("NL");
  expect(countryNameToCode("Cocos Islands")).toBe("COC");
  expect(countryNamesToCodes(["Russia", "United States of America"])).toEqual(
    new Set(["RU", "US"]),
  );
});

test("jsonToCountryList", () => {
  expect(
    jsonToCountryList('{"known":["Indonesia","United States of America"],"predicted":[]}')
  ).toEqual({
    known: ["Indonesia", "United States of America"],
    predicted: [],
  });
  expect(
    jsonToCountryList('{"known":["Indonesia"],"predicted":["United States of America"]}')
  ).toEqual({
    known: ["Indonesia"],
    predicted: ["United States of America"],
  });
});

const loadRegions = () =>
  convertTopoToGeoJson(
    JSON.parse(
      readFileSync(join(process.cwd(), "public/map/mdd-regions.topo.json"), "utf8"),
    ),
  );

const polygonFor = (geoData: GeoJSON.FeatureCollection, code: string) =>
  geoData.features.find(
    (feature) =>
      feature.properties?.mdd_code === code && feature.geometry.type !== "Point",
  );

const centroidCodes = (geoData: GeoJSON.FeatureCollection) =>
  geoData.features.map((feature) => feature.properties?.mdd_code);

test("every map feature carries an MDD region code and name", () => {
  const geoData = loadRegions();
  for (const feature of geoData.features) {
    expect(typeof feature.properties?.mdd_code).toBe("string");
    expect(typeof feature.properties?.name).toBe("string");
  }
});

test("territories listed separately in MDD are separate map regions", () => {
  const geoData = loadRegions();
  for (const code of ["GF", "AZO", "MAD", "CNY", "EC-GAL", "IN-ANI", "RE", "GP", "BON", "SAB", "STE", "AC"]) {
    expect(polygonFor(geoData, code), code).toBeDefined();
  }
  expect(polygonFor(geoData, "GF")?.properties?.name).toBe("French Guiana");
  expect(polygonFor(geoData, "TW")?.properties?.name).toBe("Taiwan");
});

test("disputed areas are merged into the MDD region", () => {
  const codes = new Set(centroidCodes(loadRegions()));
  for (const naturalEarthCode of ["CN-TW", "-99", "EH", "SOL", "CYN"]) {
    expect(codes.has(naturalEarthCode)).toBe(false);
  }
  // Somaliland is part of Somalia; Crimea is part of Ukraine.
  const geoData = loadRegions();
  const contains = (code: string, [x, y]: [number, number]) => {
    const geometry = polygonFor(geoData, code)!.geometry as GeoJSON.MultiPolygon | GeoJSON.Polygon;
    const polygons = geometry.type === "Polygon" ? [geometry.coordinates] : geometry.coordinates;
    return polygons.some((polygon) => {
      let inside = false;
      const ring = polygon[0];
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const [xi, yi] = ring[i];
        const [xj, yj] = ring[j];
        if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
      }
      return inside;
    });
  };
  expect(contains("SO", [45.0, 9.5])).toBe(true); // Hargeisa
  expect(contains("UA", [34.1, 44.95])).toBe(true); // Simferopol
  expect(contains("RU", [34.1, 44.95])).toBe(false);
  expect(contains("FR", [-53.0, 4.0])).toBe(false); // French Guiana is not France
});

test("small islands have point markers", () => {
  const geoData = loadRegions();
  const markers = geoData.features.filter((feature) => feature.properties?.marker);
  const codes = new Set(markers.map((feature) => feature.properties?.mdd_code));
  for (const code of ["SG", "AZO", "CNY", "BV", "EC-GAL", "IN-ANI"]) {
    expect(codes.has(code), code).toBe(true);
  }
  for (const marker of markers) expect(marker.geometry.type).toBe("Point");
});

test("every MDD region name resolves to a drawable map region", () => {
  const codes = new Set(centroidCodes(loadRegions()));
  const names = JSON.parse(
    readFileSync(join(process.cwd(), "public/map/mdd-regions.names.json"), "utf8"),
  ) as Record<string, string>;
  const stats = JSON.parse(
    readFileSync(join(process.cwd(), "db/data/country_stats.json"), "utf8"),
  ) as { countryData: Record<string, unknown> };

  for (const code of Object.values(names)) expect(codes.has(code), code).toBe(true);
  for (const code of Object.keys(stats.countryData)) {
    expect(codes.has(code), code).toBe(true);
  }
  expect(countryNamesToCodes(["French Guiana", "United Kingdom"])).toEqual(
    new Set(["GF", "GB"]),
  );
});
