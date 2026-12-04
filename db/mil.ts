// Parser for parsing the MIL json file
import type { HybridStatus, MilMetadata } from "./mil_model";
import milRaw from "./data/mil.json";

const META_PARENT_DIR = "/mil-images";

function parseMilJson(): MilMetadata[] {
  return (milRaw as any[]).map((item) => ({
    milId: item.milId,
    mddId: Number.parseInt(item.mddId, 10),
    isUncertainIdentification: item.isUncertainIdentification ?? false,
    description: item.description?.replace(/\|/g, ", ") ?? "",
    location: item.location ?? "",
    distribution: item.distribution ?? "",
    orientation: item.orientation ?? "",
    photographer: item.photographer ?? "",
    dateTaken: item.dateTaken ?? "",
    filePath: `${META_PARENT_DIR}/${item.milId}.webp`,
    milSciName: item.milSciName ?? "",
    hybridStatus: parseHybridStatus(item.hybridStatus),
    hybridParentIds: Array.isArray(item.hybridParentIds)
      ? item.hybridParentIds.map(Number).filter(Number.isInteger)
      : [],
  }));
}

// Data built by an older parser has no hybrid fields; those images are
// simply not labelled.
function parseHybridStatus(value: unknown): HybridStatus | null {
  return value === "hybrid" || value === "possible" ? value : null;
}

function getMilMetadataByMddId(mddId: number): MilMetadata[] {
  const allMilImages = parseMilJson();
  return allMilImages.filter((mil) => mil.mddId === mddId);
}

/**
 * Images for a species page: the species' own images, followed by images of
 * crosses that have it as a parent.
 */
function getSpeciesPageMilMetadata(mddId: number): MilMetadata[] {
  const allMilImages = parseMilJson();
  const own = allMilImages.filter((mil) => mil.mddId === mddId);
  const crosses = allMilImages.filter(
    (mil) => mil.mddId !== mddId && mil.hybridParentIds.includes(mddId),
  );
  return [...own, ...crosses];
}

function getLandscapeImages(): MilMetadata[] {
  const allMilImages = parseMilJson();
  return allMilImages.filter((mil) => mil.orientation === "landscape");
}

function getPortraitImages(): MilMetadata[] {
  const allMilImages = parseMilJson();
  return allMilImages.filter((mil) => mil.orientation === "portrait");
}

export {
  getMilMetadataByMddId,
  getSpeciesPageMilMetadata,
  parseMilJson,
  getLandscapeImages,
  getPortraitImages,
};
