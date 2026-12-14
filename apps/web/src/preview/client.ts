import type { components } from "@visiox/contracts";

type SearchResult = components["schemas"]["SearchResult"];
type DiscoveryResponse = components["schemas"]["DiscoveryResponse"];
type Place = components["schemas"]["Place"];
type LayerCollection = components["schemas"]["LayerCollection"];
type Provenance = components["schemas"]["Provenance"];

export class ApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

const MOCK: Omit<Provenance, "retrieved_at"> = {
  provider: "visiox-mock",
  licence: "Synthetic development catalog. Not a geocoding provider and not for navigation.",
  attribution: "VISIO-X mock catalog. Not Photon, not OpenStreetMap, and not a commercial places API.",
  freshness: "static",
  coverage: "small synthetic global sample",
  is_mock: true,
};

const ATTRIBUTION =
  "Natural Earth (public domain). Development tiles from MapLibre demotiles — not for production. Production basemap will be self-hosted Protomaps PMTiles, map data © OpenStreetMap contributors (ODbL).";

const TILES = "https://demotiles.maplibre.org/tiles/{z}/{x}/{y}.pbf";
const GLYPHS = "https://demotiles.maplibre.org/font/{fontstack}/{range}.pbf";
const USGS_FEED = "https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_day.geojson";

type Entry = { id: string; name: string; category: string; lat: number; lon: number; address: string };

/** Same synthetic rows the GEO CORE mock adapter serves. is_mock stays true. */
const CATALOG: readonly Entry[] = [
  { id: "vx:place:mock:paris", name: "Paris", category: "city", lat: 48.8566, lon: 2.3522, address: "Paris, France" },
  { id: "vx:place:mock:eiffel-tower", name: "Eiffel Tower", category: "landmark", lat: 48.8584, lon: 2.2945, address: "Paris, France" },
  { id: "vx:place:mock:tokyo", name: "Tokyo", category: "city", lat: 35.6762, lon: 139.6503, address: "Tokyo, Japan" },
  { id: "vx:place:mock:sydney-opera-house", name: "Sydney Opera House", category: "landmark", lat: -33.8568, lon: 151.2153, address: "Sydney, Australia" },
  { id: "vx:place:mock:nairobi", name: "Nairobi", category: "city", lat: -1.2921, lon: 36.8219, address: "Nairobi, Kenya" },
  { id: "vx:place:mock:new-york", name: "New York", category: "city", lat: 40.7128, lon: -74.006, address: "New York, United States" },
  { id: "vx:place:mock:reykjavik", name: "Reykjavik", category: "city", lat: 64.1466, lon: -21.9426, address: "Reykjavik, Iceland" },
  { id: "vx:place:mock:cairo", name: "Cairo", category: "city", lat: 30.0444, lon: 31.2357, address: "Cairo, Egypt" },
  { id: "vx:place:mock:rio-de-janeiro", name: "Rio de Janeiro", category: "city", lat: -22.9068, lon: -43.1729, address: "Rio de Janeiro, Brazil" },
  { id: "vx:place:mock:singapore", name: "Singapore", category: "city", lat: 1.3521, lon: 103.8198, address: "Singapore" },
  { id: "vx:place:mock:cape-town", name: "Cape Town", category: "city", lat: -33.9249, lon: 18.4241, address: "Cape Town, South Africa" },
  { id: "vx:place:mock:anchorage", name: "Anchorage", category: "city", lat: 61.2181, lon: -149.9003, address: "Anchorage, United States" },
];

const CATEGORY_WORDS: Record<string, string> = {
  city: "city",
  cities: "city",
  landmark: "landmark",
  landmarks: "landmark",
};

function provenance(): Provenance {
  return { ...MOCK, retrieved_at: new Date().toISOString() };
}

function toPlace(entry: Entry): Place {
  return {
    id: entry.id,
    name: entry.name,
    category: entry.category,
    location: { lat: entry.lat, lon: entry.lon },
    address: entry.address,
    summary: "Synthetic catalog entry for development. Not a live place record.",
    provenance: provenance(),
  };
}

function rank(entry: Entry, query: string): number {
  const name = entry.name.toLowerCase();
  const address = entry.address.toLowerCase();
  if (name === query) return 1;
  if (name.startsWith(query)) return 0.8;
  if (name.includes(query)) return 0.6;
  if (address.includes(query)) return 0.4;
  if (entry.category.includes(query)) return 0.3;
  return 0;
}

export function searchPlaces(query: string): Promise<SearchResult> {
  const trimmed = query.trim();
  const normalized = trimmed.toLowerCase();
  const stamp = provenance();
  const category = CATEGORY_WORDS[normalized];
  let intent: SearchResult["intent"] = "unknown";
  let entries: Entry[] = [];
  if (category) {
    intent = "category";
    entries = CATALOG.filter((entry) => entry.category === category);
  } else {
    const ranked = CATALOG.map((entry) => ({ entry, score: rank(entry, normalized) }))
      .filter((row) => row.score > 0)
      .sort((a, b) => b.score - a.score || a.entry.name.localeCompare(b.entry.name));
    if (ranked.length > 0) {
      intent = "place";
      entries = ranked.map((row) => row.entry);
    }
  }
  const results = entries.slice(0, 10).map((entry) => {
    const place = toPlace(entry);
    return {
      result_type: "place" as const,
      id: place.id,
      title: place.name,
      subtitle: place.address,
      location: place.location,
      place,
      provenance: place.provenance,
    };
  });
  return Promise.resolve({ intent, query: trimmed, results, provenance: stamp });
}

export function fetchPlace(id: string): Promise<Place> {
  const entry = CATALOG.find((place) => place.id === id);
  if (!entry) return Promise.reject(new ApiError(404, `No place with id ${id}.`));
  return Promise.resolve(toPlace(entry));
}

function isContext(value: string | null): value is DiscoveryResponse["context"] {
  return value === "GLOBAL" || value === "LOCAL" || value === "SEARCH" || value === "SELECTED_LOCATION";
}

export function fetchDiscovery(params: URLSearchParams): Promise<DiscoveryResponse> {
  const raw = params.get("context");
  const stamp = provenance();
  if (!isContext(raw)) {
    return Promise.reject(new ApiError(400, "context must be LOCAL, GLOBAL, SEARCH, or SELECTED_LOCATION."));
  }
  const context = raw;
  const cards = (context === "GLOBAL" ? CATALOG.slice(0, 8) : CATALOG.slice(0, 5)).map((entry) => {
    const place = toPlace(entry);
    return {
      id: `vx:discovery:mock:${context.toLowerCase()}:${entry.id}`,
      title: place.name,
      summary: `Mock highlight. ${place.summary}`,
      context,
      place_id: place.id,
      location: place.location,
      provenance: place.provenance,
    };
  });
  if (context === "SELECTED_LOCATION") {
    const place = CATALOG.find((entry) => entry.id === params.get("place_id"));
    if (!place) return Promise.resolve({ context, cards: [], provenance: stamp });
    const record = toPlace(place);
    return Promise.resolve({
      context,
      provenance: stamp,
      cards: [
        {
          id: `vx:discovery:mock:selected:${record.id}`,
          title: record.name,
          summary: record.summary ?? "",
          context,
          place_id: record.id,
          location: record.location,
          provenance: record.provenance,
        },
      ],
    });
  }
  if (context === "SEARCH") {
    return searchPlaces(params.get("q") ?? "").then((found) => ({
      context,
      provenance: stamp,
      cards: found.results.map((hit) => ({
        id: `vx:discovery:mock:search:${hit.id}`,
        title: hit.title,
        summary: hit.place?.summary ?? "Synthetic catalog entry for development. Not a live place record.",
        context,
        place_id: hit.place?.id,
        location: hit.location,
        provenance: stamp,
      })),
    }));
  }
  return Promise.resolve({ context, cards, provenance: stamp });
}

export function fetchLayers(): Promise<LayerCollection> {
  const now = new Date().toISOString();
  const base = {
    provider: "maplibre-demotiles",
    licence: "Natural Earth public domain. MapLibre demo tiles are BSD-3-Clause and for development only.",
    attribution: ATTRIBUTION,
    retrieved_at: now,
    freshness: "static development tiles",
    coverage: "global countries, zoom 0–6",
    is_mock: false,
  } satisfies Provenance;
  return Promise.resolve({
    provenance: {
      provider: "geocore",
      licence: "Catalogue assembled for the file preview. GEO CORE was not running.",
      attribution: "See each layer.",
      retrieved_at: now,
      freshness: "per request",
      coverage: "configured layers",
      is_mock: false,
    },
    layers: [
      {
        id: "basemap",
        title: "Development basemap (Natural Earth)",
        kind: "basemap",
        visible_by_default: true,
        attribution: ATTRIBUTION,
        provenance: base,
      },
      {
        id: "usgs-earthquakes",
        title: "USGS earthquakes M2.5+ (past day)",
        kind: "geojson",
        visible_by_default: false,
        attribution: "Credit: U.S. Geological Survey",
        data_path: "usgs-earthquakes",
        provenance: {
          provider: "usgs",
          licence: "U.S. public domain",
          attribution: "Credit: U.S. Geological Survey",
          retrieved_at: now,
          freshness: "USGS summary feed, updated about every minute",
          coverage: "global, magnitude 2.5 and above, past day",
          is_mock: false,
        },
      },
    ],
  });
}

export async function fetchLayerData(path: string): Promise<{
  type: "FeatureCollection";
  features: { id?: string | number; geometry?: { type?: string; coordinates?: number[] }; properties?: { mag?: number; title?: string; place?: string } | null }[];
}> {
  if (!path.includes("usgs")) {
    throw new ApiError(404, "This preview only loads the USGS earthquake feed directly.");
  }
  let response: Response;
  try {
    response = await fetch(USGS_FEED, { headers: { accept: "application/geo+json, application/json" } });
  } catch {
    throw new ApiError(0, "The USGS earthquake feed could not be reached. No earthquake records were synthesized.");
  }
  if (!response.ok) {
    throw new ApiError(response.status, "The USGS earthquake feed could not be reached. No earthquake records were synthesized.");
  }
  const body = (await response.json()) as { type?: string; features?: unknown[] };
  if (body.type !== "FeatureCollection" || !Array.isArray(body.features)) {
    throw new ApiError(502, "USGS feed was not a GeoJSON FeatureCollection. No earthquake records were synthesized.");
  }
  return { type: "FeatureCollection", features: body.features as never[] };
}

export function mapStyleFor(scheme: string): Record<string, unknown> {
  const dark = scheme !== "light";
  const ocean = dark ? "#0E1A22" : "#D7E4EA";
  const land = dark ? "#243028" : "#E6E1D4";
  const line = dark ? "#8AA399" : "#4E646E";
  const label = dark ? "#E7EEE9" : "#1C2421";
  const halo = dark ? "#0E1A22" : "#F4F1EA";
  return {
    version: 8,
    name: `VISIO-X development basemap (${dark ? "dark" : "light"})`,
    glyphs: GLYPHS,
    sources: {
      "natural-earth": {
        type: "vector",
        tiles: [TILES],
        attribution: ATTRIBUTION,
        minzoom: 0,
        maxzoom: 6,
      },
    },
    layers: [
      { id: "ocean", type: "background", paint: { "background-color": ocean } },
      { id: "countries", type: "fill", source: "natural-earth", "source-layer": "countries", paint: { "fill-color": land } },
      { id: "coastline", type: "line", source: "natural-earth", "source-layer": "countries", paint: { "line-color": line, "line-width": 0.8 } },
      {
        id: "country-labels",
        type: "symbol",
        source: "natural-earth",
        "source-layer": "centroids",
        layout: { "text-field": ["get", "NAME"], "text-font": ["Open Sans Semibold"], "text-size": 12 },
        paint: { "text-color": label, "text-halo-color": halo, "text-halo-width": 1.2 },
      },
    ],
    metadata: {
      visiox: {
        development_only: true,
        production_basemap: "Self-hosted Protomaps PMTiles. Not provisioned in this development build.",
        provenance: {
          provider: "maplibre-demotiles",
          licence: "Natural Earth public domain. MapLibre demo tiles are BSD-3-Clause and for development only.",
          attribution: ATTRIBUTION,
          retrieved_at: new Date().toISOString(),
          freshness: "static development tiles",
          coverage: "global countries, zoom 0–6",
          is_mock: false,
        },
      },
    },
  };
}
