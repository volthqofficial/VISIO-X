import { stamp } from "../provenance.js";
import type { LayerData, Provenance } from "../types.js";

export const USGS_FEED_URL =
  "https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_day.geojson";

export const USGS_ATTRIBUTION = "Credit: U.S. Geological Survey";

export function usgsProvenance(now: Date): Provenance {
  return stamp(
    {
      provider: "usgs",
      licence: "U.S. public domain",
      attribution: USGS_ATTRIBUTION,
      freshness: "USGS summary feed, updated about every minute",
      coverage: "global, magnitude 2.5 and above, past day",
      is_mock: false,
    },
    now,
  );
}

interface UsgsFeed {
  type?: unknown;
  features?: unknown;
  metadata?: unknown;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export async function fetchEarthquakeCollection(options: {
  fetchImpl: typeof fetch;
  feedUrl: string;
  now: Date;
}): Promise<LayerData> {
  const response = await options.fetchImpl(options.feedUrl, {
    headers: {
      accept: "application/geo+json, application/json",
      "user-agent": "VISIO-X-geocore/0.0 (local development)",
    },
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) {
    throw new Error(`USGS feed responded ${response.status}. No earthquake records were synthesized.`);
  }
  const body = (await response.json()) as UsgsFeed;
  if (body.type !== "FeatureCollection" || !Array.isArray(body.features)) {
    throw new Error("USGS feed was not a GeoJSON FeatureCollection. No earthquake records were synthesized.");
  }
  const features = body.features.filter((feature) => {
    if (!isRecord(feature)) return false;
    const geometry = feature.geometry;
    return isRecord(geometry) && geometry.type === "Point";
  });
  return {
    type: "FeatureCollection",
    features,
    metadata: body.metadata,
    provenance: usgsProvenance(options.now),
  };
}
