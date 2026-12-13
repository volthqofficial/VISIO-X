import maplibregl from "maplibre-gl";

/** MapLibre is the web map engine. The Home screen mounts it in a later milestone. */
export function mapLibreVersion(): string {
  return maplibregl.getVersion();
}
