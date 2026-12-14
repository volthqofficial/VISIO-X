function envOr(name: string, fallback: string): string {
  const value = process.env[name];
  if (value === undefined || value.trim() === "") return fallback;
  return value;
}

export const config = {
  host: envOr("HOST", "127.0.0.1"),
  port: Number(envOr("PORT", "8787")),
  logLevel: envOr("LOG_LEVEL", "info"),
  usgsEarthquakeFeedUrl: envOr(
    "USGS_EARTHQUAKE_FEED_URL",
    "https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_day.geojson",
  ),
  mapStyleTilesUrl: envOr(
    "MAP_STYLE_TILES_URL",
    "https://demotiles.maplibre.org/tiles/{z}/{x}/{y}.pbf",
  ),
  mapStyleGlyphsUrl: envOr(
    "MAP_STYLE_GLYPHS_URL",
    "https://demotiles.maplibre.org/font/{fontstack}/{range}.pbf",
  ),
};
