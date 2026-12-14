/**
 * Builds the MDD region map shared by the website and the MDD app.
 *
 * Source: Natural Earth 1:50m admin-0 map units, regrouped into MDD regions
 * using db/data/mdd_map_regions.json (the only hand-edited input).
 *
 * Outputs:
 *   public/map/mdd-regions.topo.json   TopoJSON, object "regions"; every feature has
 *                                      mdd_code, name, label_x, label_y (points also marker: true)
 *   src/data/mdd-regions.names.json    MDD region name -> MDD code (imported at build time)
 *
 * The build fails if any countryDistribution name in db/data/mdd.json has no
 * code or no drawable feature.
 *
 * Usage: bun run build-mdd-map  (set NE_MAP_UNITS=/path/to/file.geojson to skip the download)
 */
import type { CountryRegionCode } from "../db/country_stats_model";
import { normalizeRegionCodes } from "./region-codes";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
// @ts-expect-error mapshaper ships no type declarations
import mapshaper from "mapshaper";

type Position = number[];
type Bbox = [west: number, south: number, east: number, north: number];

interface RegionDefinition {
  name: string;
  ne?: string[];
  clip?: { from: string; bbox: Bbox };
  split?: { from: string; start: Position; end: Position };
  marker?: [number, number];
}

interface Crosswalk {
  source: { url: string; version: string };
  unassigned: Record<string, string>;
  regions: Record<string, RegionDefinition>;
}

interface NeFeature {
  properties: Record<string, any>;
  geometry: { type: "Polygon" | "MultiPolygon"; coordinates: any };
}

const ROOT = process.cwd();
const DATA_DIR = join(ROOT, "db", "data");
const OUT_DIR = join(ROOT, "public", "map");
const TOPO_OUT = join(OUT_DIR, "mdd-regions.topo.json");
const NAMES_DIR = join(ROOT, "src", "data");
const NAMES_OUT = join(NAMES_DIR, "mdd-regions.names.json");
const SIMPLIFY = "30%";

const readJson = <T>(path: string): T => JSON.parse(readFileSync(path, "utf8")) as T;

async function loadNaturalEarth(crosswalk: Crosswalk): Promise<{ features: NeFeature[] }> {
  const local = process.env.NE_MAP_UNITS;
  if (local) return readJson(local);

  const cacheDir = join(tmpdir(), "mdd-natural-earth", crosswalk.source.version);
  const cachePath = join(cacheDir, "ne_50m_admin_0_map_units.geojson");
  if (!existsSync(cachePath)) {
    console.log(`Downloading ${crosswalk.source.url}`);
    const response = await fetch(crosswalk.source.url);
    if (!response.ok) throw new Error(`Natural Earth download failed: ${response.status}`);
    mkdirSync(cacheDir, { recursive: true });
    writeFileSync(cachePath, await response.text());
  }
  return readJson(cachePath);
}

function bboxCenter(polygon: Position[][]): [number, number] {
  let [w, s, e, n] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [x, y] of polygon[0]) {
    w = Math.min(w, x);
    e = Math.max(e, x);
    s = Math.min(s, y);
    n = Math.max(n, y);
  }
  return [(w + e) / 2, (s + n) / 2];
}

const inBbox = ([x, y]: [number, number], [w, s, e, n]: Bbox) =>
  x >= w && x <= e && y >= s && y <= n;

/** Assigns every Natural Earth polygon part to an MDD region code. */
function assignParts(ne: { features: NeFeature[] }, crosswalk: Crosswalk) {
  const unitToCode = new Map<string, string>();
  for (const [code, region] of Object.entries(crosswalk.regions)) {
    for (const unit of region.ne ?? []) {
      if (unitToCode.has(unit)) throw new Error(`NE unit ${unit} is listed twice`);
      unitToCode.set(unit, code);
    }
  }
  const clips = Object.entries(crosswalk.regions).filter(([, r]) => r.clip);
  const splits = Object.entries(crosswalk.regions).filter(([, r]) => r.split);
  const usedClips = new Set<string>();
  const parts: GeoJSON.Feature<GeoJSON.Polygon>[] = [];
  const labels = new Map<string, { x: number; y: number; pop: number }>();

  for (const feature of ne.features) {
    const unit = feature.properties.GU_A3 as string;
    if (unit in crosswalk.unassigned) continue;
    const base = unitToCode.get(unit);
    if (!base) {
      throw new Error(`NE unit ${unit} (${feature.properties.NAME}) is not in mdd_map_regions.json`);
    }
    const label = labels.get(base);
    const pop = Number(feature.properties.POP_EST) || 0;
    if (!label || pop > label.pop) {
      labels.set(base, { x: feature.properties.LABEL_X, y: feature.properties.LABEL_Y, pop });
    }
    const polygons: Position[][][] =
      feature.geometry.type === "Polygon" ? [feature.geometry.coordinates] : feature.geometry.coordinates;
    for (const [code, region] of splits) {
      const { from, start, end } = region.split!;
      if (from !== unit) continue;
      const ring = polygons[0][0];
      const indexOf = ([x, y]: Position) => ring.findIndex(([a, b]) => a === x && b === y);
      const first = indexOf(start);
      const last = indexOf(end);
      if (first < 0 || last <= first || polygons.length !== 1 || polygons[0].length !== 1) {
        throw new Error(`Check the split of Natural Earth unit ${unit} for ${code}`);
      }
      parts.push({
        type: "Feature",
        properties: { mdd_code: code },
        geometry: { type: "Polygon", coordinates: [[...ring.slice(first, last + 1), start]] },
      });
      polygons[0] = [[...ring.slice(0, first + 1), ...ring.slice(last)]];
      usedClips.add(code);
    }
    for (const polygon of polygons) {
      const center = bboxCenter(polygon);
      const clip = clips.find(([, r]) => r.clip!.from === base && inBbox(center, r.clip!.bbox));
      const code = clip ? clip[0] : base;
      if (clip) usedClips.add(clip[0]);
      parts.push({
        type: "Feature",
        properties: { mdd_code: code },
        geometry: { type: "Polygon", coordinates: polygon },
      });
    }
  }

  for (const [code] of [...clips, ...splits]) {
    if (!usedClips.has(code)) throw new Error(`Clip for ${code} matched no polygon`);
  }
  return { parts, labels };
}

async function dissolveAndSimplify(parts: GeoJSON.Feature[]): Promise<any> {
  const input = { type: "FeatureCollection", features: parts };
  const output = await mapshaper.applyCommands(
    `-i parts.json name=regions -dissolve2 mdd_code -simplify ${SIMPLIFY} weighted keep-shapes ` +
      `-o regions.json format=topojson quantization=100000`,
    { "parts.json": input },
  );
  return JSON.parse(output["regions.json"].toString());
}

function addAttributesAndMarkers(
  topo: any,
  crosswalk: Crosswalk,
  labels: Map<string, { x: number; y: number }>,
) {
  const geometries: any[] = topo.objects.regions.geometries;
  const { scale, translate } = topo.transform;
  const quantize = ([x, y]: [number, number]) => [
    Math.round((x - translate[0]) / scale[0]),
    Math.round((y - translate[1]) / scale[1]),
  ];
  const polygonCodes = new Set<string>();

  for (const geometry of geometries) {
    const code = geometry.properties.mdd_code as string;
    const region = crosswalk.regions[code];
    const label = region.marker ? { x: region.marker[0], y: region.marker[1] } : labels.get(code);
    polygonCodes.add(code);
    geometry.properties = {
      mdd_code: code,
      name: region.name,
      label_x: label?.x ?? null,
      label_y: label?.y ?? null,
    };
  }

  for (const [code, region] of Object.entries(crosswalk.regions)) {
    if (!region.marker) continue;
    const [x, y] = region.marker;
    geometries.push({
      type: "Point",
      coordinates: quantize([x, y]),
      properties: { mdd_code: code, name: region.name, label_x: x, label_y: y, marker: true },
    });
  }

  const missing = Object.keys(crosswalk.regions).filter(
    (code) => !polygonCodes.has(code) && !crosswalk.regions[code].marker,
  );
  if (missing.length) throw new Error(`Regions with no polygon or marker: ${missing.join(", ")}`);
  return polygonCodes;
}

function buildNames(crosswalk: Crosswalk): Record<string, string> {
  const registry = readJson<CountryRegionCode>(join(DATA_DIR, "country_region_code.json"));
  const { regionToCode } = normalizeRegionCodes(registry, crosswalk.regions);
  const names: Record<string, string> = {};
  for (const [name, code] of Object.entries(regionToCode)) {
    if (crosswalk.regions[code]) names[name] = code;
  }
  return Object.fromEntries(Object.entries(names).sort(([a], [b]) => a.localeCompare(b)));
}

function validateMddCoverage(names: Record<string, string>) {
  const mddPath = join(DATA_DIR, "mdd.json");
  if (!existsSync(mddPath)) {
    console.warn("db/data/mdd.json not found; skipping coverage check");
    return;
  }
  const mdd = readJson<{ data: { speciesData: { countryDistribution?: string } }[] }>(mddPath);
  const orphans = new Set<string>();
  for (const { speciesData } of mdd.data) {
    for (const raw of (speciesData.countryDistribution ?? "").split("|")) {
      const name = raw.trim().replace(/\?+$/, "").trim();
      if (!name || name === "NA" || name.toLowerCase().includes("domesticated")) continue;
      if (!names[name]) orphans.add(name);
    }
  }
  if (orphans.size) {
    throw new Error(`MDD regions missing from the map: ${[...orphans].sort().join(", ")}`);
  }
}

async function main() {
  const crosswalk = readJson<Crosswalk>(join(DATA_DIR, "mdd_map_regions.json"));
  const ne = await loadNaturalEarth(crosswalk);
  const { parts, labels } = assignParts(ne, crosswalk);
  const topo = await dissolveAndSimplify(parts);
  addAttributesAndMarkers(topo, crosswalk, labels);
  const names = buildNames(crosswalk);
  validateMddCoverage(names);

  mkdirSync(OUT_DIR, { recursive: true });
  mkdirSync(NAMES_DIR, { recursive: true });
  const topoText = JSON.stringify(topo);
  writeFileSync(TOPO_OUT, `${topoText}\n`);
  writeFileSync(NAMES_OUT, `${JSON.stringify(names, null, 2)}\n`);
  console.log(
    `Wrote ${TOPO_OUT} (${(topoText.length / 1024).toFixed(0)} KB, ` +
      `${topo.objects.regions.geometries.length} features) and ${NAMES_OUT}`,
  );
}

await main();
