import { config } from "./config.js";
import { stamp } from "./provenance.js";

export const NATURAL_EARTH_ATTRIBUTION =
  "Natural Earth (public domain). Development tiles from MapLibre demotiles — not for production. Production basemap will be self-hosted Protomaps PMTiles, map data © OpenStreetMap contributors (ODbL).";

const PRODUCTION_BASEMAP =
  "Self-hosted Protomaps PMTiles. Not provisioned in this development build. Map data © OpenStreetMap contributors, ODbL.";

type Scheme = "light" | "dark";

const PALETTES: Record<Scheme, { ocean: string; land: string; line: string; label: string; halo: string }> = {
  dark: { ocean: "#0E1A22", land: "#243028", line: "#8AA399", label: "#E7EEE9", halo: "#0E1A22" },
  light: { ocean: "#D7E4EA", land: "#E6E1D4", line: "#4E646E", label: "#1C2421", halo: "#F4F1EA" },
};

export function buildMapStyle(scheme: Scheme, now: Date) {
  const palette = PALETTES[scheme];
  return {
    version: 8 as const,
    name: `VISIO-X development basemap (${scheme})`,
    glyphs: config.mapStyleGlyphsUrl,
    sources: {
      "natural-earth": {
        type: "vector",
        tiles: [config.mapStyleTilesUrl],
        attribution: NATURAL_EARTH_ATTRIBUTION,
        minzoom: 0,
        maxzoom: 6,
      },
    },
    layers: [
      { id: "ocean", type: "background", paint: { "background-color": palette.ocean } },
      {
        id: "countries",
        type: "fill",
        source: "natural-earth",
        "source-layer": "countries",
        paint: { "fill-color": palette.land },
      },
      {
        id: "coastline",
        type: "line",
        source: "natural-earth",
        "source-layer": "countries",
        paint: { "line-color": palette.line, "line-width": 0.8 },
      },
      {
        id: "country-labels",
        type: "symbol",
        source: "natural-earth",
        "source-layer": "centroids",
        layout: {
          "text-field": ["get", "NAME"],
          "text-font": ["Open Sans Semibold"],
          "text-size": 12,
        },
        paint: {
          "text-color": palette.label,
          "text-halo-color": palette.halo,
          "text-halo-width": 1.2,
        },
      },
    ],
    metadata: {
      visiox: {
        development_only: true,
        production_basemap: PRODUCTION_BASEMAP,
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
    },
  };
}
