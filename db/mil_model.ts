/** `hybrid` for an image MIL names as a cross; `possible` when the image is
 * linked to one species but its description mentions a hybrid. */
type HybridStatus = "hybrid" | "possible";

/** A parent species of a cross hybrid image. */
interface HybridParent {
  id: number;
  genus: string;
  specificEpithet: string;
}

interface MilMetadata {
  milId: number;
  mddId: number;
  isUncertainIdentification: boolean;
  description: string;
  location: string;
  distribution: string;
  orientation: string;
  photographer: string;
  dateTaken: string;
  filePath: string;
  /** Scientific name as written in MIL, e.g. "Ursus arctos × maritimus". */
  milSciName: string;
  hybridStatus: HybridStatus | null;
  /** MDD IDs of the parents of a cross hybrid. */
  hybridParentIds: number[];
  /** Parent species of a cross hybrid, resolved for the species page. */
  hybridParents?: HybridParent[];
}

export type { HybridParent, HybridStatus, MilMetadata };
