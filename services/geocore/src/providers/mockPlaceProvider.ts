import type { PlaceProvider } from "./placeProvider.js";
import { mockStamp } from "../provenance.js";
import type {
  DiscoveryContext,
  DiscoveryResponse,
  Place,
  SearchHit,
  SearchIntent,
  SearchResult,
} from "../types.js";

export interface CatalogEntry {
  id: string;
  name: string;
  category: string;
  lat: number;
  lon: number;
  address: string;
}

/**
 * Synthetic development catalog. Coordinates are approximate public geography
 * so the map has somewhere to fly. These rows are not copied from a provider.
 */
const CATALOG: readonly CatalogEntry[] = [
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

const COORDINATE = /^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/;

export interface DiscoveryQuery {
  context: DiscoveryContext;
  lat?: number;
  lon?: number;
  q?: string;
  placeId?: string;
}

function toPlace(entry: CatalogEntry, now: Date): Place {
  return {
    id: entry.id,
    name: entry.name,
    category: entry.category,
    location: { lat: entry.lat, lon: entry.lon },
    address: entry.address,
    summary: "Synthetic catalog entry for development. Not a live place record.",
    provenance: mockStamp(now),
  };
}

function placeHit(place: Place): SearchHit {
  return {
    result_type: "place",
    id: place.id,
    title: place.name,
    subtitle: place.address,
    location: place.location,
    place,
    provenance: place.provenance,
  };
}

function rank(entry: CatalogEntry, query: string): number {
  const name = entry.name.toLowerCase();
  const address = entry.address.toLowerCase();
  if (name === query) return 1;
  if (name.startsWith(query)) return 0.8;
  if (name.includes(query)) return 0.6;
  if (address.includes(query)) return 0.4;
  if (entry.category.includes(query)) return 0.3;
  return 0;
}

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export class MockPlaceProvider implements PlaceProvider {
  readonly id = "visiox-mock";

  async search(query: string, limit: number, now: Date): Promise<SearchResult> {
    const trimmed = query.trim();
    const normalized = trimmed.toLowerCase();
    const provenance = mockStamp(now);
    const base = { query: trimmed, provenance };

    const coordinate = COORDINATE.exec(trimmed);
    if (coordinate?.[1] !== undefined && coordinate[2] !== undefined) {
      const lat = Number(coordinate[1]);
      const lon = Number(coordinate[2]);
      if (lat < -90 || lat > 90 || lon < -180 || lon > 180) {
        return { ...base, intent: "coordinate", results: [] };
      }
      const hit: SearchHit = {
        result_type: "coordinate",
        id: `vx:coordinate:mock:${lat},${lon}`,
        title: "Coordinates (unverified)",
        subtitle: "Echoed from the query. Not reverse-geocoded.",
        location: { lat, lon },
        provenance,
      };
      return { ...base, intent: "coordinate", results: [hit] };
    }

    const category = CATEGORY_WORDS[normalized];
    let intent: SearchIntent = "unknown";
    let entries: CatalogEntry[] = [];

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
      } else if (/\d/.test(normalized)) {
        intent = "address";
      }
    }

    const results = entries.slice(0, limit).map((entry) => placeHit(toPlace(entry, now)));
    return { ...base, intent, results };
  }

  async getPlace(id: string, now: Date): Promise<Place | null> {
    const entry = CATALOG.find((place) => place.id === id);
    return entry ? toPlace(entry, now) : null;
  }

  async discovery(query: DiscoveryQuery, now: Date): Promise<DiscoveryResponse> {
    const provenance = mockStamp(now);
    if (query.context === "GLOBAL") {
      return {
        context: "GLOBAL",
        provenance,
        cards: CATALOG.slice(0, 8).map((entry) => this.card(entry, "GLOBAL", now)),
      };
    }
    if (query.context === "LOCAL") {
      const lat = query.lat ?? 0;
      const lon = query.lon ?? 0;
      const nearest = [...CATALOG].sort(
        (a, b) => haversineKm(lat, lon, a.lat, a.lon) - haversineKm(lat, lon, b.lat, b.lon),
      );
      return {
        context: "LOCAL",
        provenance,
        cards: nearest.slice(0, 5).map((entry) => this.card(entry, "LOCAL", now)),
      };
    }
    if (query.context === "SEARCH") {
      const found = await this.search(query.q ?? "", 8, now);
      return {
        context: "SEARCH",
        provenance,
        cards: found.results
          .filter((hit) => hit.place)
          .map((hit) => ({
            id: `vx:discovery:mock:search:${hit.id}`,
            title: hit.title,
            summary: hit.place?.summary ?? "Synthetic catalog entry for development. Not a live place record.",
            context: "SEARCH" as const,
            place_id: hit.place?.id,
            location: hit.location,
            provenance,
          })),
      };
    }
    const place = await this.getPlace(query.placeId ?? "", now);
    if (!place) {
      return { context: "SELECTED_LOCATION", provenance, cards: [] };
    }
    return {
      context: "SELECTED_LOCATION",
      provenance,
      cards: [
        {
          id: `vx:discovery:mock:selected:${place.id}`,
          title: place.name,
          summary: place.summary ?? "Synthetic catalog entry for development. Not a live place record.",
          context: "SELECTED_LOCATION",
          place_id: place.id,
          location: place.location,
          provenance,
        },
      ],
    };
  }

  private card(entry: CatalogEntry, context: DiscoveryContext, now: Date): DiscoveryResponse["cards"][number] {
    const place = toPlace(entry, now);
    return {
      id: `vx:discovery:mock:${context.toLowerCase()}:${entry.id}`,
      title: place.name,
      summary: `Mock highlight. ${place.summary}`,
      context,
      place_id: place.id,
      location: place.location,
      provenance: place.provenance,
    };
  }
}
