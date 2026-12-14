export interface Provenance {
  provider: string;
  licence: string;
  attribution: string;
  retrieved_at: string;
  freshness: string;
  coverage: string;
  is_mock: boolean;
}

export interface GeoPoint {
  lat: number;
  lon: number;
}

export interface Place {
  id: string;
  name: string;
  category: string;
  location: GeoPoint;
  address?: string;
  summary?: string;
  provenance: Provenance;
}

export type SearchIntent = "place" | "category" | "address" | "coordinate" | "unknown";

export interface SearchHit {
  result_type: "place" | "category" | "address" | "coordinate";
  id: string;
  title: string;
  subtitle?: string;
  location?: GeoPoint;
  place?: Place;
  provenance: Provenance;
}

export interface SearchResult {
  intent: SearchIntent;
  query: string;
  results: SearchHit[];
  provenance: Provenance;
}

export type DiscoveryContext = "LOCAL" | "GLOBAL" | "SEARCH" | "SELECTED_LOCATION";

export interface DiscoveryCard {
  id: string;
  title: string;
  summary: string;
  context: DiscoveryContext;
  place_id?: string;
  location?: GeoPoint;
  provenance: Provenance;
}

export interface DiscoveryResponse {
  context: DiscoveryContext;
  cards: DiscoveryCard[];
  provenance: Provenance;
}

export interface Layer {
  id: string;
  title: string;
  kind: "basemap" | "overlay" | "geojson";
  visible_by_default: boolean;
  attribution: string;
  data_path?: string;
  provenance: Provenance;
}

export interface LayerCollection {
  layers: Layer[];
  provenance: Provenance;
}

export interface LayerData {
  type: "FeatureCollection";
  features: unknown[];
  provenance: Provenance;
  metadata?: unknown;
}

export interface ErrorBody {
  status: number;
  error: string;
  message: string;
}
