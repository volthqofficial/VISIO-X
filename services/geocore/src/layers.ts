import { NATURAL_EARTH_ATTRIBUTION } from "./mapStyle.js";
import { stamp } from "./provenance.js";
import { USGS_ATTRIBUTION, usgsProvenance } from "./providers/usgsEarthquakes.js";
import type { LayerCollection } from "./types.js";

export const EARTHQUAKE_LAYER_ID = "usgs-earthquakes";
export const BASEMAP_LAYER_ID = "basemap";

export function listLayers(now: Date): LayerCollection {
  return {
    provenance: stamp(
      {
        provider: "geocore",
        licence: "Catalogue assembled by GEO CORE from the layer records below.",
        attribution: "See each layer.",
        freshness: "per request",
        coverage: "configured layers",
        is_mock: false,
      },
      now,
    ),
    layers: [
      {
        id: BASEMAP_LAYER_ID,
        title: "Development basemap (Natural Earth)",
        kind: "basemap",
        visible_by_default: true,
        attribution: NATURAL_EARTH_ATTRIBUTION,
        provenance: stamp(
          {
            provider: "maplibre-demotiles",
            licence:
              "Natural Earth public domain. MapLibre demo tiles are BSD-3-Clause and for development only.",
            attribution: NATURAL_EARTH_ATTRIBUTION,
            freshness: "static development tiles",
            coverage: "global countries, zoom 0–6",
            is_mock: false,
          },
          now,
        ),
      },
      {
        id: EARTHQUAKE_LAYER_ID,
        title: "USGS earthquakes M2.5+ (past day)",
        kind: "geojson",
        visible_by_default: false,
        attribution: USGS_ATTRIBUTION,
        data_path: `/v1/layers/${EARTHQUAKE_LAYER_ID}/data`,
        provenance: usgsProvenance(now),
      },
    ],
  };
}
