import { useState } from "preact/hooks";
import type { HybridParent, MilMetadata } from "../../../db/mil_model";
import { MilAttributionByMddId } from "./Attribution";

export default function MilImages({
  metadata,
  species,
  mddId,
}: {
  metadata: MilMetadata[];
  species: string;
  /** The species this page is for; its name is not linked in hybrid notes. */
  mddId?: number;
}) {
  const [current, setCurrent] = useState(0);
  const [imgError, setImgError] = useState(false);
  const image = metadata[current];
  const isFirst = current === 0;
  const isLast = current === metadata.length - 1;
  const hybridCount = metadata.filter((m) => m.hybridStatus).length;

  const handlePrev = () => {
    setCurrent((c) => c - 1);
    setImgError(false);
  };
  const handleNext = () => {
    setCurrent((c) => c + 1);
    setImgError(false);
  };

  return (
    <div className="mil-images bg-gradient-to-br dark:from-spectra-900 dark:to-spectra-800/30 from-spectra-50 to-spectra-100/50 backdrop-blur-sm rounded-2xl overflow-hidden mt-2 mb-4 shadow-sm border border-spectra-200/60 dark:border-spectra-700/60 hover:shadow-md transition-all duration-300">
      {!image ? (
        <p className="text-gray-500 p-4">No images available</p>
      ) : (
        <>
          {/* Image container */}
          <div className="relative w-full">
            {imgError ? (
              <div className="w-full flex items-center justify-center bg-spectra-100 dark:bg-spectra-900 text-gray-400 dark:text-gray-500 text-sm py-10">
                No image available
              </div>
            ) : (
              <div className="w-full max-h-[400px] md:max-h-[520px] bg-spectra-50 dark:bg-spectra-900 overflow-hidden">
                <img
                  src={image.filePath}
                  alt={imageAlt(image, species)}
                  title={image.description}
                  className="w-full h-full max-h-[400px] md:max-h-[520px] object-contain"
                  onError={() => setImgError(true)}
                />
              </div>
            )}

            {image.hybridStatus && (
              <HybridBadge image={image} />
            )}

            {/* Prev button */}
            <button
              onClick={handlePrev}
              disabled={isFirst}
              aria-label="Previous image"
              className={`
                absolute left-2 top-1/2 -translate-y-1/2
                bg-black/50 hover:bg-black/75 text-white
                rounded-full w-10 h-10 flex items-center justify-center
                transition-opacity
                ${
                  isFirst
                    ? "opacity-30 cursor-not-allowed"
                    : "opacity-100 cursor-pointer"
                }
              `}
            >
              ‹
            </button>

            {/* Next button */}
            <button
              onClick={handleNext}
              disabled={isLast}
              aria-label="Next image"
              className={`
                absolute right-2 top-1/2 -translate-y-1/2
                bg-black/50 hover:bg-black/75 text-white
                rounded-full w-10 h-10 flex items-center justify-center
                transition-opacity
                ${
                  isLast
                    ? "opacity-30 cursor-not-allowed"
                    : "opacity-100 cursor-pointer"
                }
              `}
            >
              ›
            </button>

            {/* Counter badge */}
            <span className="absolute bottom-2 right-3 bg-black/50 text-white text-sm px-2 py-0.5 rounded-full">
              {current + 1} / {metadata.length}
            </span>
          </div>
          <ImageCaption image={image} mddId={mddId} />
          {hybridCount > 0 && (
            <p className="mx-4 pb-3 -mt-1 text-xs text-spectra-700 dark:text-spectra-300">
              Includes {hybridCount} hybrid {hybridCount === 1 ? "image" : "images"}.
            </p>
          )}
        </>
      )}
    </div>
  );
}

function imageAlt(image: MilMetadata, species: string): string {
  const base =
    image.hybridStatus === "hybrid"
      ? image.milSciName || species
      : image.description || `${species} image`;
  if (image.hybridStatus === "hybrid") return `${base} (hybrid)`;
  if (image.hybridStatus === "possible") return `${base} (possible hybrid)`;
  return base;
}

/** A pill over the image: solid for a hybrid, outlined for a possible one. */
function HybridBadge({ image }: { image: MilMetadata }) {
  const isHybrid = image.hybridStatus === "hybrid";
  const label = isHybrid ? "Hybrid" : "Possible hybrid";
  return (
    <span
      data-hybrid-badge
      role="img"
      aria-label={
        isHybrid && image.milSciName
          ? `Hybrid image: ${image.milSciName}`
          : `${label} image`
      }
      className={`
        absolute top-2 left-3 inline-flex items-center
        px-2.5 py-0.5 rounded-full text-sm font-semibold shadow-sm border
        ${
          isHybrid
            ? "bg-spectra-700 text-white border-spectra-700 dark:bg-spectra-200 dark:text-spectra-950 dark:border-spectra-200"
            : "bg-white/90 text-spectra-800 border-spectra-700 dark:bg-spectra-950/90 dark:text-spectra-200 dark:border-spectra-300"
        }
      `}
    >
      {label}
    </span>
  );
}

/** "Hybrid: Ursus arctos × U. maritimus" or "Possible hybrid". */
function HybridNote({ image, mddId }: { image: MilMetadata; mddId?: number }) {
  const parents = image.hybridParents ?? [];
  return (
    <p className="mb-2 px-3 py-1.5 rounded-lg border border-spectra-400 bg-spectra-50 text-spectra-900 dark:border-spectra-500 dark:bg-spectra-950/60 dark:text-spectra-100">
      {image.hybridStatus === "possible" ? (
        <span className="font-semibold">Possible hybrid</span>
      ) : (
        <>
          <span className="font-semibold">Hybrid: </span>
          {parents.length < 2 ? (
            <i>{image.milSciName}</i>
          ) : (
            parents.map((parent, index) => (
              <span key={parent.id}>
                {index > 0 && " × "}
                <ParentName
                  parent={parent}
                  abbreviateGenus={index > 0 && parent.genus === parents[0].genus}
                  isLink={parent.id !== mddId}
                />
              </span>
            ))
          )}
        </>
      )}
    </p>
  );
}

function ParentName({
  parent,
  abbreviateGenus,
  isLink,
}: {
  parent: HybridParent;
  abbreviateGenus: boolean;
  isLink: boolean;
}) {
  const genus = abbreviateGenus ? `${parent.genus.charAt(0)}.` : parent.genus;
  const name = <i>{`${genus} ${parent.specificEpithet}`}</i>;
  if (!isLink) return name;
  return (
    <a
      href={`/taxon/${parent.id}`}
      className="underline font-semibold hover:text-spectra-700 dark:hover:text-spectra-300"
    >
      {name}
    </a>
  );
}

function ImageCaption({ image, mddId }: { image: MilMetadata; mddId?: number }) {
  return (
    <div className="mt-2 mx-4 pb-3 text-spectra-800 dark:text-spectra-100 text-sm">
      {image.hybridStatus && <HybridNote image={image} mddId={mddId} />}
      <div className="grid grid-cols-[auto_auto_1fr] gap-x-1">
        <span>Location</span>
        <span>:</span>
        <span className="pl-1">{image.location ?? "Unknown"}</span>
        <span>Date taken</span>
        <span>:</span>
        <span className="pl-1">
          {image.dateTaken && !isNaN(new Date(image.dateTaken).getTime())
            ? new Date(image.dateTaken).toLocaleDateString("en-GB", {
                day: "numeric",
                month: "long",
                year: "numeric",
              })
            : "Unknown"}
        </span>
        {image.description && (
          <>
            <span>Description</span>
            <span>:</span>
            <span className="pl-1">{image.description}</span>
          </>
        )}
      </div>
      <p className="mt-2">Distribution :</p>
      <p>{image.distribution ?? "Unknown"}</p>
      {image.isUncertainIdentification && (
        <div className="mt-4 text-xs italic">
          <p>Notes :</p>
          <p>
            The species identification is uncertain. This individual may
            represent a different taxon.
          </p>
        </div>
      )}
      <MilAttributionByMddId milId={image.milId} />
    </div>
  );
}
