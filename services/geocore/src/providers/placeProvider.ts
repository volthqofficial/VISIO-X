import type { DiscoveryQuery } from "./mockPlaceProvider.js";
import type { DiscoveryResponse, Place, SearchResult } from "../types.js";

/**
 * Geocoding seam. v1 ships MockPlaceProvider only.
 * A self-hosted Photon adapter can replace it without changing HTTP routes.
 * Photon is not called from this process.
 */
export interface PlaceProvider {
  readonly id: string;
  search(query: string, limit: number, now: Date): Promise<SearchResult>;
  getPlace(id: string, now: Date): Promise<Place | null>;
  discovery(query: DiscoveryQuery, now: Date): Promise<DiscoveryResponse>;
}
