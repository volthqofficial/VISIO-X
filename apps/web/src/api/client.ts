import type { components } from "@visiox/contracts";

export type SearchResult = components["schemas"]["SearchResult"];
export type DiscoveryResponse = components["schemas"]["DiscoveryResponse"];
export type Place = components["schemas"]["Place"];
export type LayerCollection = components["schemas"]["LayerCollection"];
export type ErrorBody = components["schemas"]["Error"];

export class ApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function readError(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as Partial<ErrorBody>;
    if (typeof body.message === "string") return body.message;
  } catch {
    /* The body was not the error schema. */
  }
  return `GEO CORE responded ${response.status}.`;
}

export async function apiGet<T>(path: string): Promise<T> {
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    throw new ApiError(0, "You appear to be offline. GEO CORE was not contacted.");
  }
  let response: Response;
  try {
    response = await fetch(path, { headers: { accept: "application/json" } });
  } catch {
    throw new ApiError(0, "GEO CORE could not be reached.");
  }
  if (!response.ok) throw new ApiError(response.status, await readError(response));
  return (await response.json()) as T;
}

export function searchPlaces(query: string): Promise<SearchResult> {
  return apiGet(`/v1/search?q=${encodeURIComponent(query)}`);
}

export function fetchDiscovery(params: URLSearchParams): Promise<DiscoveryResponse> {
  return apiGet(`/v1/discovery?${params.toString()}`);
}

export function fetchPlace(id: string): Promise<Place> {
  return apiGet(`/v1/places/${encodeURIComponent(id)}`);
}

export function fetchLayers(): Promise<LayerCollection> {
  return apiGet("/v1/layers");
}

export interface EarthquakeCollection {
  type: "FeatureCollection";
  features: EarthquakeFeature[];
}

export interface EarthquakeFeature {
  id?: string | number;
  geometry?: { type?: string; coordinates?: number[] };
  properties?: { mag?: number; title?: string; place?: string } | null;
}

export function fetchLayerData(path: string): Promise<EarthquakeCollection> {
  return apiGet(path);
}

/** URL of the GEO CORE style, or a style object in the file preview build. */
export function mapStyleFor(scheme: string): string {
  const colorScheme = scheme === "light" ? "light" : "dark";
  return `/v1/map/style?color_scheme=${colorScheme}`;
}
