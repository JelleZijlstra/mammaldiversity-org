"use client";
import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import * as Plot from "@observablehq/plot";
import {
  convertTopoToGeoJson,
  MDD_REGIONS_MAP_URL,
} from "../../libs/country_utils";
import { countryNamesToCodes } from "../../libs/species_map";

const KNOWN_COLOR = "#117554";
const PREDICTED_COLOR = "#FFEB00";
type ProjectionOption = Plot.PlotOptions["projection"];

const mapClasses = "min-w-lg md:max-w-full mx-auto";

let cachedWorldGeoJSON: WorldGeoJSON | null = null;

interface GeoFeatureProperties {
  mdd_code?: string;
  name?: string;
  marker?: boolean;
  [key: string]: string | number | boolean | undefined;
}

interface GeoFeature {
  type: "Feature";
  properties: GeoFeatureProperties | null;
  geometry: unknown;
}

interface WorldGeoJSON {
  type: "FeatureCollection";
  features: GeoFeature[];
}

interface FeatureCacheEntry {
  status: "known" | "predicted" | null;
  name: string;
}

const isPointFeature = (feature: GeoFeature): boolean =>
  feature.geometry !== null &&
  typeof feature.geometry === "object" &&
  "type" in feature.geometry &&
  feature.geometry.type === "Point";

interface Props {
  knownDistribution?: string[];
  predictedDistribution?: string[];
  knownColor?: string;
  predictedColor?: string;
  projection?: string | Plot.ProjectionOptions;
  width?: number;
  height?: number;
}

function SpeciesDistributionMap({
  knownDistribution = [],
  predictedDistribution = [],
  knownColor = KNOWN_COLOR,
  predictedColor = PREDICTED_COLOR,
  projection = "equal-earth",
  width,
  height,
}: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const frameRef = useRef<number | null>(null);
  const [containerWidth, setContainerWidth] = useState<number | null>(null);
  const [world, setWorld] = useState<WorldGeoJSON | null>(null);

  const knownCountryCodes = useMemo(
    () => countryNamesToCodes(knownDistribution),
    [knownDistribution],
  );

  const predictedCountryCodes = useMemo(
    () => countryNamesToCodes(predictedDistribution),
    [predictedDistribution],
  );

  const { featureCache, baseFeatures, highlightedFeatures } = useMemo(() => {
    const cache = new WeakMap<GeoFeature, FeatureCacheEntry>();
    const base: GeoFeature[] = [];
    const highlighted: GeoFeature[] = [];

    if (!world?.features?.length) {
      return {
        featureCache: cache,
        baseFeatures: base,
        highlightedFeatures: highlighted,
      };
    }

    for (const feature of world.features) {
      const code = feature.properties?.mdd_code;

      let status: FeatureCacheEntry["status"] = null;
      if (code && knownCountryCodes.has(code)) {
        status = "known";
      } else if (code && predictedCountryCodes.has(code)) {
        status = "predicted";
      }

      cache.set(feature, {
        status,
        name: feature.properties?.name ?? "Unknown Country",
      });
      if (!isPointFeature(feature)) base.push(feature);
      if (status !== null) highlighted.push(feature);
    }

    return {
      featureCache: cache,
      baseFeatures: base,
      highlightedFeatures: highlighted,
    };
  }, [
    world,
    knownCountryCodes,
    predictedCountryCodes,
  ]);

  // Load TopoJSON — uses module-level cache to prevent re-fetching on remount
  useEffect(() => {
    if (cachedWorldGeoJSON) {
      setWorld(cachedWorldGeoJSON);
      return;
    }

    let cancelled = false;

    async function loadWorldData() {
      try {
        const response = await fetch(MDD_REGIONS_MAP_URL);
        if (!response.ok)
          throw new Error(`Failed to fetch map: ${response.statusText}`);
        const topoData = await response.json();
        const geoData = convertTopoToGeoJson(
          topoData,
        ) as unknown as WorldGeoJSON;
        if (!cancelled && Array.isArray(geoData.features)) {
          cachedWorldGeoJSON = geoData;
          setWorld(geoData);
        }
      } catch (err) {
        console.error("Failed to load country map:", err);
      }
    }

    loadWorldData();

    return () => {
      cancelled = true;
    };
  }, []);

  // Responsive width
  useEffect(() => {
    if (!ref.current) return;
    const el = ref.current;

    setContainerWidth(el.clientWidth || 0);

    const observer = new ResizeObserver((entries) => {
      if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
      frameRef.current = requestAnimationFrame(() => {
        frameRef.current = null;
        const entry = entries[0];
        if (!entry) return;
        const newWidth = entry.contentRect.width;
        setContainerWidth((prev) =>
          prev === null || Math.abs(prev - newWidth) > 2 ? newWidth : prev,
        );
      });
    });

    observer.observe(el);

    return () => {
      if (frameRef.current !== null) {
        cancelAnimationFrame(frameRef.current);
        frameRef.current = null;
      }
      observer.disconnect();
    };
  }, []);

  // Create Observable Plot
  useEffect(() => {
    if (!ref.current || !world?.features?.length || containerWidth === null) {
      return;
    }

    const container = ref.current;
    const isDark =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-color-scheme: dark)").matches;

    const plotWidth = width ?? containerWidth ?? 980;
    const plotHeight = height ?? plotWidth * 0.52;

    const plot = Plot.plot({
      projection: projection as ProjectionOption,
      width: plotWidth,
      height: plotHeight,
      style: { overflow: "visible" },
      marks: [
        Plot.geo(baseFeatures, {
          fill: (d: GeoFeature) => {
            const status = featureCache.get(d)?.status;
            if (status === "known") return knownColor;
            if (status === "predicted") return predictedColor;
            return isDark ? "#333" : "#f0f0f0";
          },
          stroke: "currentColor",
          strokeWidth: 0.25,
          strokeOpacity: 0.3,
        }),

        Plot.geo(highlightedFeatures, {
          r: 4.5,
          fill: (d: GeoFeature) => {
            if (!isPointFeature(d)) return "transparent";
            const status = featureCache.get(d)?.status;
            if (status === "known") return knownColor;
            if (status === "predicted") return predictedColor;
            return "transparent";
          },
          stroke: (d: GeoFeature) =>
            isPointFeature(d) ? "currentColor" : "none",
          strokeWidth: (d: GeoFeature) => (isPointFeature(d) ? 1.2 : 0),
          title: (d: GeoFeature) =>
            featureCache.get(d)?.name ?? "Unknown Country",
          tip: {
            fontSize: 12,
            lineHeight: 1.4,
            fill: isDark ? "#000" : "#fff",
            stroke: isDark ? "#000" : "#fff",
            strokeWidth: 1,
          },
        }),

        Plot.sphere({
          stroke: "currentColor",
          strokeOpacity: 0.2,
          fill: "none",
        }),
        Plot.graticule({
          stroke: "currentColor",
          strokeOpacity: 0.1,
          strokeDasharray: "2,2",
        }),
      ],
    });

    container.innerHTML = "";
    container.append(plot);

    // Clean up prohibited ARIA attributes on SVG groups (<g>)
    const svgElement = container.querySelector("svg");
    if (svgElement) {
      const ariaGroups = svgElement.querySelectorAll("g[aria-label]");
      ariaGroups.forEach((el) => {
        const label = el.getAttribute("aria-label");
        if (label === "geo" || label === "tip" || label === "graticule" || label === "sphere") {
          el.removeAttribute("aria-label");
        } else {
          el.setAttribute("role", "group");
        }
      });
    }

    return () => {
      if (plot.parentNode) plot.remove();
    };
  }, [
    world,
    featureCache,
    baseFeatures,
    highlightedFeatures,
    knownColor,
    predictedColor,
    projection,
    containerWidth,
    width,
    height,
  ]);

  return (
    <>
      {predictedDistribution.length > 0 && (
        <div className="flex items-center gap-4 text-sm text-gray-500 dark:text-gray-400 mb-1">
          <span className="inline-flex items-center gap-2">
            <span className="w-3 h-3 rounded-full inline-block bg-[#117554]" />
            <span>Known</span>
          </span>
          <span className="inline-flex items-center gap-2">
            <span className="w-3 h-3 rounded-full inline-block bg-[#FFEB00]" />
            <span>Predicted distribution</span>
          </span>
        </div>
      )}
      <div ref={ref} className={mapClasses} />
    </>
  );
}

export default SpeciesDistributionMap;
