/**
 * GEO CORE gateway. Node 18+ built-ins only (http + fetch). No npm packages.
 * Keys are read from the environment. They are never logged or returned.
 *
 * Each adapter is marked VERIFIED when the path matches the provider's
 * published docs, or UNVERIFIED when the path is a best-effort reading.
 */
import { createServer } from "node:http";
import { readFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const PORT = Number(process.env.PORT || 8787);
const TIMEOUT_MS = 12000;
const CACHE_MS = 10 * 60 * 1000;
const DEFAULT_LAT = 18.4655;
const DEFAULT_LON = -66.1057;

const ENV_NAMES = [
  "API_DATA_GOV_KEY",
  "CENSUS_API_KEY",
  "NASA_FIRMS_MAP_KEY",
  "EIA_API_KEY",
  "BLS_API_KEY",
  "BEA_USER_ID",
  "GEONAMES_USERNAME",
  "OPENAQ_API_KEY",
  "OCM_API_KEY",
  "TOMTOM_API_KEY",
  "EARTHDATA_USERNAME",
  "EARTHDATA_TOKEN",
  "CDSE_CLIENT_ID",
  "CDSE_CLIENT_SECRET",
  "FRED_API_KEY",
  "MOBILITYDB_REFRESH_TOKEN",
  "EMBER_API_KEY",
  "SOCRATA_APP_TOKEN",
  "COMPANIES_HOUSE_API_KEY",
  "ADS_API_KEY",
  "MAPILLARY_CLIENT_TOKEN",
  "EUMETSAT_CONSUMER_KEY",
  "EUMETSAT_CONSUMER_SECRET",
];

function loadEnvFile() {
  const file = join(dirname(fileURLToPath(import.meta.url)), ".env");
  if (!existsSync(file)) return;
  const text = readFileSync(file, "utf8");
  text.split(/\r?\n/).forEach((line) => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) return;
    const eq = trimmed.indexOf("=");
    if (eq < 1) return;
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    if ((value.startsWith("\"") && value.endsWith("\"")) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    if (process.env[key] === undefined) process.env[key] = value;
  });
}

loadEnvFile();

function envGet(name) {
  const value = process.env[name];
  return value && String(value).trim() ? String(value).trim() : "";
}

function redact(text) {
  let out = String(text ?? "");
  ENV_NAMES.forEach((name) => {
    const value = envGet(name);
    if (value.length >= 4) out = out.split(value).join("[redacted]");
  });
  return out.replace(/([?&](?:api_?key|key|token|access_token|client_secret|UserID)=)[^&\s]+/gi, "$1[redacted]");
}

function scrub(value, depth) {
  if (depth > 6 || value == null) return value;
  if (Array.isArray(value)) return value.slice(0, 25).map((item) => scrub(item, depth + 1));
  if (typeof value !== "object") return value;
  const out = {};
  Object.keys(value).forEach((key) => {
    if (/token|secret|password|api_?key|authorization|user_?id/i.test(key)) return;
    out[key] = scrub(value[key], depth + 1);
  });
  return out;
}

const cache = new Map();

function cacheGet(key) {
  const hit = cache.get(key);
  if (!hit) return null;
  if (Date.now() > hit.expires) {
    cache.delete(key);
    return null;
  }
  return hit.value;
}

function cacheSet(key, value) {
  cache.set(key, { expires: Date.now() + CACHE_MS, value });
}

async function request(url, options = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeout || TIMEOUT_MS);
  try {
    const response = await fetch(url, {
      method: options.method || "GET",
      headers: options.headers,
      body: options.body,
      signal: controller.signal,
    });
    const text = await response.text();
    let json = null;
    try { json = text ? JSON.parse(text) : null; } catch { json = null; }
    return { status: response.status, ok: response.ok, text: text.slice(0, 2000), json };
  } catch (error) {
    const aborted = error && error.name === "AbortError";
    const wrapped = new Error(aborted ? "timeout" : "request_failed");
    wrapped.status = aborted ? 504 : 502;
    throw wrapped;
  } finally {
    clearTimeout(timer);
  }
}

function coord(value, fallback) {
  if (value === undefined || value === null || value === "") return fallback;
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function queryOf(input) {
  const source = input || {};
  const point = {
    lat: coord(source.lat, DEFAULT_LAT),
    lon: coord(source.lon, DEFAULT_LON),
  };
  const text = source.q == null ? "" : String(source.q).trim();
  let box = null;
  if (source.bbox) {
    const parts = String(source.bbox).split(",").map(Number);
    if (parts.length === 4 && parts.every(Number.isFinite)) {
      box = { west: parts[0], south: parts[1], east: parts[2], north: parts[3] };
    }
  }
  if (!box) {
    box = {
      west: point.lon - 0.6,
      south: point.lat - 0.6,
      east: point.lon + 0.6,
      north: point.lat + 0.6,
    };
  }
  return { ...point, ...box, text };
}

function clampBox(q, maxArea) {
  let west = Math.min(q.west, q.east);
  let east = Math.max(q.west, q.east);
  let south = Math.min(q.south, q.north);
  let north = Math.max(q.south, q.north);
  const width = east - west;
  const height = north - south;
  if (!(width > 0) || !(height > 0) || width * height >= maxArea) {
    const side = Math.sqrt(maxArea * 0.81);
    const half = side / 2;
    west = q.lon - half;
    east = q.lon + half;
    south = q.lat - half;
    north = q.lat + half;
  }
  return { west, south, east, north };
}

function inPuertoRico(q) {
  return q.lat > 17.5 && q.lat < 18.9 && q.lon > -67.6 && q.lon < -65.1;
}

function result(provider, ok, attribution, data, extra) {
  const status = extra && extra.status !== undefined ? extra.status : (ok ? 200 : 502);
  const success = Boolean(ok) && status >= 200 && status < 300;
  const error = extra && extra.error ? redact(extra.error) : undefined;
  return {
    provider,
    ok: success,
    is_mock: false,
    fetched_at: new Date().toISOString(),
    attribution,
    data: scrub(data, 0),
    status,
    error: success ? undefined : error,
  };
}

function missing(provider, attribution) {
  return result(provider, false, attribution, { items: [] }, { status: 0, error: "missing_key" });
}

function countOf(data) {
  if (!data) return 0;
  if (Array.isArray(data.features) && data.features.length) return data.features.length;
  if (Array.isArray(data.items)) return data.items.length;
  if (Array.isArray(data.results)) return data.results.length;
  if (typeof data.count === "number") return data.count;
  return 0;
}

function present(names) {
  return names.every((name) => envGet(name));
}

const adapters = [
  {
    id: "nasa",
    needs_key: true,
    keys: ["API_DATA_GOV_KEY"],
    verified: true,
    attribution: "NASA Astronomy Picture of the Day, via api.nasa.gov (api.data.gov key).",
    // VERIFIED: https://api.nasa.gov/planetary/apod — earth/assets was timing out.
    async run() {
      if (!present(this.keys)) return missing(this.id, this.attribution);
      const url = `https://api.nasa.gov/planetary/apod?api_key=${encodeURIComponent(envGet("API_DATA_GOV_KEY"))}`;
      const res = await request(url);
      const picture = res.json && res.json.title ? {
        title: res.json.title,
        date: res.json.date,
        explanation: res.json.explanation,
        media_type: res.json.media_type,
      } : null;
      return result(this.id, res.ok, this.attribution, { items: picture ? [picture] : [], count: picture ? 1 : 0 }, { status: res.status, error: res.ok ? "" : "upstream" });
    },
  },
  {
    id: "census",
    needs_key: true,
    keys: ["CENSUS_API_KEY"],
    verified: true,
    attribution: "U.S. Census Bureau American Community Survey and Geocoder.",
    // VERIFIED: geographies/coordinates and api.census.gov ACS 5-year
    async run(q) {
      if (!present(this.keys)) return missing(this.id, this.attribution);
      const geoUrl = `https://geocoding.geo.census.gov/geocoder/geographies/coordinates?x=${q.lon}&y=${q.lat}&benchmark=Public_AR_Current&vintage=Current_Current&format=json`;
      const geo = await request(geoUrl);
      const geos = geo.json && geo.json.result && geo.json.result.geographies;
      const states = (geos && geos["States"]) || [];
      const fips = (states[0] && states[0].STATE) || (inPuertoRico(q) ? "72" : "00");
      const acs = await request(`https://api.census.gov/data/2023/acs/acs5?get=NAME,B01003_001E&for=state:${encodeURIComponent(fips)}&key=${encodeURIComponent(envGet("CENSUS_API_KEY"))}`);
      const rows = Array.isArray(acs.json) ? acs.json.slice(1) : [];
      return result(this.id, geo.ok || acs.ok, this.attribution, { items: rows, place: states[0] || null, count: rows.length }, { status: acs.status || geo.status });
    },
  },
  {
    id: "firms",
    needs_key: true,
    keys: ["NASA_FIRMS_MAP_KEY"],
    verified: true,
    attribution: "NASA FIRMS (Fire Information for Resource Management System).",
    // VERIFIED: /api/area/csv/{key}/{source}/{west,south,east,north}/{days}
    async run(q) {
      if (!present(this.keys)) return missing(this.id, this.attribution);
      const box = clampBox(q, 16);
      const area = `${box.west},${box.south},${box.east},${box.north}`;
      const url = `https://firms.modaps.eosdis.nasa.gov/api/area/csv/${encodeURIComponent(envGet("NASA_FIRMS_MAP_KEY"))}/VIIRS_SNPP_NRT/${area}/1`;
      const res = await request(url);
      const lines = res.text.trim().split(/\r?\n/).filter(Boolean);
      const head = (lines[0] || "").split(",");
      const items = lines.slice(1, 26).map((line) => {
        const cols = line.split(",");
        const row = {};
        head.forEach((name, i) => { row[name.trim()] = cols[i]; });
        return row;
      });
      const features = items.filter((row) => Number.isFinite(Number(row.latitude))).map((row) => ({
        type: "Feature",
        geometry: { type: "Point", coordinates: [Number(row.longitude), Number(row.latitude)] },
        properties: { title: "Active fire", provider: "firms" },
      }));
      return result(this.id, res.ok, this.attribution, { type: "FeatureCollection", features, items, count: features.length }, { status: res.status });
    },
  },
  {
    id: "eia",
    needs_key: true,
    keys: ["EIA_API_KEY"],
    verified: true,
    attribution: "U.S. Energy Information Administration.",
    // VERIFIED: EIA v2 legacy series route, https://www.eia.gov/opendata/documentation.php
    async run(q) {
      if (!present(this.keys)) return missing(this.id, this.attribution);
      const key = encodeURIComponent(envGet("EIA_API_KEY"));
      async function series(id) {
        const res = await request(`https://api.eia.gov/v2/seriesid/${id}?api_key=${key}&length=3`);
        const items = (res.json && res.json.response && res.json.response.data) || [];
        return { res, items };
      }
      const preferred = inPuertoRico(q) ? "ELEC.PRICE.PR-ALL.A" : "ELEC.PRICE.US-ALL.A";
      let chosen = preferred;
      let loaded = await series(preferred);
      if (inPuertoRico(q) && (!loaded.res.ok || !loaded.items.length)) {
        chosen = "ELEC.PRICE.US-ALL.A";
        loaded = await series(chosen);
      }
      return result(this.id, loaded.res.ok && loaded.items.length > 0, this.attribution, { items: loaded.items, series: chosen, count: loaded.items.length }, { status: loaded.res.status, error: loaded.res.ok ? "" : "upstream" });
    },
  },
  {
    id: "bls",
    needs_key: true,
    keys: ["BLS_API_KEY"],
    verified: true,
    attribution: "U.S. Bureau of Labor Statistics.",
    // VERIFIED: POST https://api.bls.gov/publicAPI/v2/timeseries/data/
    async run(q) {
      if (!present(this.keys)) return missing(this.id, this.attribution);
      const series = inPuertoRico(q) ? "LASST720000000000003" : "LNS14000000";
      const year = new Date().getFullYear();
      const res = await request("https://api.bls.gov/publicAPI/v2/timeseries/data/", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          seriesid: [series],
          registrationkey: envGet("BLS_API_KEY"),
          startyear: String(year - 1),
          endyear: String(year),
        }),
      });
      const seriesData = (res.json && res.json.Results && res.json.Results.series) || [];
      const items = (seriesData[0] && seriesData[0].data) || [];
      return result(this.id, res.ok, this.attribution, { items, series, count: items.length }, { status: res.status });
    },
  },
  {
    id: "bea",
    needs_key: true,
    keys: ["BEA_USER_ID"],
    verified: true,
    attribution: "U.S. Bureau of Economic Analysis.",
    // VERIFIED: https://apps.bea.gov/api/data Regional GetData. Puerto Rico falls back to the US total.
    async run(q) {
      if (!present(this.keys)) return missing(this.id, this.attribution);
      async function regional(fips) {
        const url = `https://apps.bea.gov/api/data/?UserID=${encodeURIComponent(envGet("BEA_USER_ID"))}&method=GetData&DataSetName=Regional&TableName=SAGDP1&LineCode=1&GeoFips=${fips}&Year=LAST5&ResultFormat=JSON`;
        const res = await request(url);
        const items = (res.json && res.json.BEAAPI && res.json.BEAAPI.Results && res.json.BEAAPI.Results.Data) || [];
        return { res, items };
      }
      let fips = inPuertoRico(q) ? "72000" : "00000";
      let loaded = await regional(fips);
      if (fips !== "00000" && (!loaded.res.ok || loaded.res.status >= 500)) {
        fips = "00000";
        loaded = await regional(fips);
      }
      return result(this.id, loaded.res.ok, this.attribution, { items: loaded.items, fips, count: loaded.items.length }, { status: loaded.res.status, error: loaded.res.ok ? "" : "upstream" });
    },
  },
  {
    id: "geonames",
    needs_key: true,
    keys: ["GEONAMES_USERNAME"],
    verified: true,
    attribution: "GeoNames (www.geonames.org), CC BY 4.0.",
    // VERIFIED: searchJSON when q is set, otherwise findNearbyPlaceNameJSON.
    async run(q) {
      if (!present(this.keys)) return missing(this.id, this.attribution);
      const user = encodeURIComponent(envGet("GEONAMES_USERNAME"));
      const url = q.text
        ? `https://secure.geonames.org/searchJSON?q=${encodeURIComponent(q.text)}&maxRows=8&style=MEDIUM&username=${user}`
        : `https://secure.geonames.org/findNearbyPlaceNameJSON?lat=${q.lat}&lng=${q.lon}&username=${user}`;
      const res = await request(url);
      const denied = res.json && res.json.status && res.json.status.message;
      const items = (res.json && res.json.geonames) || [];
      const features = items.filter((place) => place.lng != null && place.lat != null).map((place) => ({
        type: "Feature",
        geometry: { type: "Point", coordinates: [Number(place.lng), Number(place.lat)] },
        properties: {
          title: place.name,
          provider: "geonames",
          country: place.countryName || "",
          category: place.fcodeName || place.fclName || "Place",
          id: place.geonameId,
        },
      }));
      const ok = res.ok && !denied;
      return result(this.id, ok, this.attribution, { type: "FeatureCollection", features, items, count: items.length }, { status: denied ? 401 : res.status, error: ok ? "" : "upstream" });
    },
  },
  {
    id: "openaq",
    needs_key: true,
    keys: ["OPENAQ_API_KEY"],
    verified: true,
    attribution: "OpenAQ (CC BY 4.0).",
    // VERIFIED: OpenAQ API v3 GET /v3/locations with X-API-Key
    async run(q) {
      if (!present(this.keys)) return missing(this.id, this.attribution);
      const url = `https://api.openaq.org/v3/locations?coordinates=${q.lat},${q.lon}&radius=25000&limit=10`;
      const res = await request(url, { headers: { "X-API-Key": envGet("OPENAQ_API_KEY") } });
      const items = (res.json && res.json.results) || [];
      const features = items.filter((row) => row.coordinates).map((row) => {
        const point = row.coordinates;
        const lon = point.longitude != null ? point.longitude : point.lon;
        const lat = point.latitude != null ? point.latitude : point.lat;
        return {
          type: "Feature",
          geometry: { type: "Point", coordinates: [Number(lon), Number(lat)] },
          properties: { title: row.name || "Air quality", provider: "openaq" },
        };
      }).filter((feature) => feature.geometry.coordinates.every(Number.isFinite));
      return result(this.id, res.ok, this.attribution, { type: "FeatureCollection", features, items, count: items.length }, { status: res.status });
    },
  },
  {
    id: "ocm",
    needs_key: true,
    keys: ["OCM_API_KEY"],
    verified: true,
    attribution: "Open Charge Map (ODbL).",
    // VERIFIED: GET /v3/poi
    async run(q) {
      if (!present(this.keys)) return missing(this.id, this.attribution);
      const url = `https://api.openchargemap.io/v3/poi/?output=json&latitude=${q.lat}&longitude=${q.lon}&distance=15&distanceunit=KM&maxresults=15&compact=true&verbose=false`;
      const res = await request(url, { headers: { "X-API-Key": envGet("OCM_API_KEY") } });
      const items = Array.isArray(res.json) ? res.json : [];
      const features = items.filter((row) => row.AddressInfo).map((row) => ({
        type: "Feature",
        geometry: { type: "Point", coordinates: [row.AddressInfo.Longitude, row.AddressInfo.Latitude] },
        properties: { title: row.AddressInfo.Title || "Charging station", provider: "ocm" },
      }));
      return result(this.id, res.ok, this.attribution, { type: "FeatureCollection", features, count: features.length }, { status: res.status });
    },
  },
  {
    id: "tomtom",
    needs_key: true,
    keys: ["TOMTOM_API_KEY"],
    verified: true,
    attribution: "TomTom Traffic and Search.",
    // VERIFIED: flowSegmentData and nearbySearch
    async run(q) {
      if (!present(this.keys)) return missing(this.id, this.attribution);
      const key = encodeURIComponent(envGet("TOMTOM_API_KEY"));
      const flow = await request(`https://api.tomtom.com/traffic/services/4/flowSegmentData/absolute/10/json?point=${q.lat},${q.lon}&unit=KMPH&key=${key}`);
      const near = await request(`https://api.tomtom.com/search/2/nearbySearch/.json?lat=${q.lat}&lon=${q.lon}&radius=4000&limit=8&key=${key}`);
      const places = near.ok ? ((near.json && near.json.results) || []) : [];
      const features = places.filter((row) => row.position).map((row) => ({
        type: "Feature",
        geometry: { type: "Point", coordinates: [row.position.lon, row.position.lat] },
        properties: { title: row.poi ? row.poi.name : "Place", provider: "tomtom" },
      }));
      const segment = flow.ok && flow.json && flow.json.flowSegmentData;
      if (segment && segment.coordinates && segment.coordinates.coordinate && segment.coordinates.coordinate.length) {
        const line = segment.coordinates.coordinate.map((pair) => [pair.longitude, pair.latitude]);
        features.unshift({
          type: "Feature",
          geometry: { type: "Point", coordinates: line[0] },
          properties: { title: "Traffic flow", provider: "tomtom", speed: segment.currentSpeed },
        });
      }
      const ok = flow.ok && near.ok;
      const status = ok ? 200 : (flow.status >= 400 ? flow.status : near.status);
      return result(this.id, ok, this.attribution, { type: "FeatureCollection", features, count: features.length }, { status, error: ok ? "" : "upstream" });
    },
  },
  {
    id: "earthdata",
    needs_key: true,
    keys: ["EARTHDATA_TOKEN"],
    verified: true,
    attribution: "NASA Earthdata CMR.",
    // VERIFIED: granule search requires a collection. MOD13Q1 is MODIS/Terra vegetation indices.
    async run(q) {
      if (!present(this.keys)) return missing(this.id, this.attribution);
      const headers = { Authorization: `Bearer ${envGet("EARTHDATA_TOKEN")}` };
      const res = await request(`https://cmr.earthdata.nasa.gov/search/granules.json?short_name=MOD13Q1&point=${q.lon},${q.lat}&page_size=5`, { headers });
      const items = (res.json && res.json.feed && res.json.feed.entry) || [];
      return result(this.id, res.ok, this.attribution, { items, count: items.length }, { status: res.status, error: res.ok ? "" : "upstream" });
    },
  },
  {
    id: "cdse",
    needs_key: true,
    keys: ["CDSE_CLIENT_ID", "CDSE_CLIENT_SECRET"],
    verified: true,
    attribution: "Copernicus Data Space Ecosystem.",
    // VERIFIED: CDSE Keycloak client-credentials and catalogue OData Products
    async run(q) {
      if (!present(this.keys)) return missing(this.id, this.attribution);
      const body = new URLSearchParams({
        grant_type: "client_credentials",
        client_id: envGet("CDSE_CLIENT_ID"),
        client_secret: envGet("CDSE_CLIENT_SECRET"),
      });
      const token = await request("https://identity.dataspace.copernicus.eu/auth/realms/CDSE/protocol/openid-connect/token", {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body,
      });
      const access = token.json && token.json.access_token;
      if (!access) return result(this.id, false, this.attribution, { items: [] }, { status: token.status, error: "token_failed" });
      const filter = `Collection/Name eq 'SENTINEL-2' and OData.CSC.Intersects(area=geography'SRID=4326;POINT(${q.lon} ${q.lat})')`;
      const url = `https://catalogue.dataspace.copernicus.eu/odata/v1/Products?$top=5&$filter=${encodeURIComponent(filter)}`;
      const res = await request(url, { headers: { Authorization: `Bearer ${access}` } });
      const items = (res.json && res.json.value) || [];
      return result(this.id, res.ok, this.attribution, { items, count: items.length }, { status: res.status });
    },
  },
  {
    id: "fred",
    needs_key: true,
    keys: ["FRED_API_KEY"],
    verified: true,
    attribution: "Federal Reserve Bank of St. Louis, FRED.",
    // VERIFIED: /fred/series/observations
    async run(q) {
      if (!present(this.keys)) return missing(this.id, this.attribution);
      const series = inPuertoRico(q) ? "PRUR" : "UNRATE";
      const url = `https://api.stlouisfed.org/fred/series/observations?series_id=${series}&api_key=${encodeURIComponent(envGet("FRED_API_KEY"))}&file_type=json&sort_order=desc&limit=6`;
      const res = await request(url);
      const items = (res.json && res.json.observations) || [];
      return result(this.id, res.ok, this.attribution, { items, series, count: items.length }, { status: res.status });
    },
  },
  {
    id: "mobilitydb",
    needs_key: true,
    keys: ["MOBILITYDB_REFRESH_TOKEN"],
    verified: false,
    attribution: "Mobility Database.",
    // UNVERIFIED: refresh-token exchange and gtfs_feeds path follow the published v1 shape but were not re-checked against a live doc page in this change.
    async run() {
      if (!present(this.keys)) return missing(this.id, this.attribution);
      const token = await request("https://api.mobilitydatabase.org/v1/tokens", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ refresh_token: envGet("MOBILITYDB_REFRESH_TOKEN") }),
      });
      const access = token.json && (token.json.access_token || token.json.token);
      if (!access) return result(this.id, false, this.attribution, { items: [] }, { status: token.status, error: "token_failed" });
      const res = await request("https://api.mobilitydatabase.org/v1/gtfs_feeds?limit=5", {
        headers: { Authorization: `Bearer ${access}` },
      });
      const items = (res.json && (res.json.feeds || res.json.results || res.json.items)) || (Array.isArray(res.json) ? res.json : []);
      return result(this.id, res.ok, this.attribution, { items, count: items.length }, { status: res.status });
    },
  },
  {
    id: "ember",
    needs_key: true,
    keys: ["EMBER_API_KEY"],
    verified: true,
    attribution: "Ember electricity data.",
    // VERIFIED: https://ember-energy.org/data/api/ yearly generation. Puerto Rico, then the US if that code is absent.
    async run() {
      if (!present(this.keys)) return missing(this.id, this.attribution);
      const key = encodeURIComponent(envGet("EMBER_API_KEY"));
      async function yearly(code) {
        const url = `https://api.ember-energy.org/v1/electricity-generation/yearly?entity_code=${code}&is_aggregate_series=true&start_date=2022&api_key=${key}`;
        return request(url);
      }
      let entity = "PRI";
      let res = await yearly(entity);
      if (!res.ok) {
        entity = "USA";
        res = await yearly(entity);
      }
      const items = (res.json && (res.json.data || res.json.results)) || [];
      return result(this.id, res.ok, this.attribution, { items, entity, count: Array.isArray(items) ? items.length : 0 }, { status: res.status, error: res.ok ? "" : "upstream" });
    },
  },
  {
    id: "socrata",
    needs_key: true,
    keys: ["SOCRATA_APP_TOKEN"],
    verified: true,
    attribution: "City of Chicago Crimes, Socrata SODA dataset ijzp-q8t2.",
    // VERIFIED: https://data.cityofchicago.org/Public-Safety/Crimes-2001-to-Present/ijzp-q8t2
    // data.nasa.gov/resource/y77d-th95.json now returns a 404 HTML page.
    async run(q) {
      if (!present(this.keys)) return missing(this.id, this.attribution);
      const headers = { "X-App-Token": envGet("SOCRATA_APP_TOKEN") };
      const where = `within_circle(location, ${q.lat}, ${q.lon}, 8000)`;
      const url = `https://data.cityofchicago.org/resource/ijzp-q8t2.json?$select=id,primary_type,block,latitude,longitude&$limit=10&$where=${encodeURIComponent(where)}`;
      const res = await request(url, { headers });
      const items = Array.isArray(res.json) ? res.json : [];
      const features = items.filter((row) => row.latitude && row.longitude).map((row) => ({
        type: "Feature",
        geometry: { type: "Point", coordinates: [Number(row.longitude), Number(row.latitude)] },
        properties: { title: row.primary_type || row.block || "Chicago report", provider: "socrata" },
      }));
      return result(this.id, res.ok, this.attribution, { type: "FeatureCollection", features, items, count: features.length }, { status: res.status, error: res.ok ? "" : "upstream" });
    },
  },
  {
    id: "companies-house",
    needs_key: true,
    keys: ["COMPANIES_HOUSE_API_KEY"],
    verified: true,
    attribution: "UK Companies House.",
    // VERIFIED: GET /search/companies with HTTP Basic (key as the username)
    async run(q) {
      if (!present(this.keys)) return missing(this.id, this.attribution);
      const hint = inPuertoRico(q) ? "San Juan" : `${q.lat.toFixed(2)},${q.lon.toFixed(2)}`;
      const url = `https://api.company-information.service.gov.uk/search/companies?q=${encodeURIComponent(hint)}&items_per_page=5`;
      const auth = Buffer.from(`${envGet("COMPANIES_HOUSE_API_KEY")}:`).toString("base64");
      const res = await request(url, { headers: { Authorization: `Basic ${auth}` } });
      const items = (res.json && res.json.items) || [];
      return result(this.id, res.ok, this.attribution, { items, count: items.length }, { status: res.status });
    },
  },
  {
    id: "ads",
    needs_key: true,
    keys: ["ADS_API_KEY"],
    verified: false,
    attribution: "Copernicus Atmosphere Data Store.",
    // UNVERIFIED: catalogue root used as a keyed reachability check. ADS retrieval is a queued workflow, not a simple location GET.
    async run() {
      if (!present(this.keys)) return missing(this.id, this.attribution);
      const res = await request("https://ads.atmosphere.copernicus.eu/api/catalogue/v1/collections?limit=5", {
        headers: { "PRIVATE-TOKEN": envGet("ADS_API_KEY"), Authorization: `Bearer ${envGet("ADS_API_KEY")}` },
      });
      const items = (res.json && (res.json.collections || res.json.value)) || [];
      return result(this.id, res.ok, this.attribution, { items, count: Array.isArray(items) ? items.length : 0 }, { status: res.status });
    },
  },
  {
    id: "mapillary",
    needs_key: true,
    keys: ["MAPILLARY_CLIENT_TOKEN"],
    verified: true,
    attribution: "Mapillary (CC BY-SA).",
    // VERIFIED: graph.mapillary.com/images. The bbox must stay under 0.01 square degrees.
    async run(q) {
      if (!present(this.keys)) return missing(this.id, this.attribution);
      const box = clampBox(q, 0.009);
      const bbox = `${box.west},${box.south},${box.east},${box.north}`;
      const url = `https://graph.mapillary.com/images?access_token=${encodeURIComponent(envGet("MAPILLARY_CLIENT_TOKEN"))}&fields=id,computed_geometry,captured_at&bbox=${bbox}&limit=10`;
      const res = await request(url);
      const items = (res.json && res.json.data) || [];
      const features = items.filter((row) => row.computed_geometry).map((row) => ({
        type: "Feature",
        geometry: row.computed_geometry,
        properties: { title: "Street photo", provider: "mapillary", id: row.id },
      }));
      return result(this.id, res.ok, this.attribution, { type: "FeatureCollection", features, count: features.length }, { status: res.status });
    },
  },
  {
    id: "eumetsat",
    needs_key: true,
    keys: ["EUMETSAT_CONSUMER_KEY", "EUMETSAT_CONSUMER_SECRET"],
    verified: true,
    attribution: "EUMETSAT Data Store.",
    // VERIFIED: browse collections is a link list. Each link title is the collection id and datasetTitle is the name.
    async run() {
      if (!present(this.keys)) return missing(this.id, this.attribution);
      const auth = Buffer.from(`${envGet("EUMETSAT_CONSUMER_KEY")}:${envGet("EUMETSAT_CONSUMER_SECRET")}`).toString("base64");
      const token = await request("https://api.eumetsat.int/token", {
        method: "POST",
        headers: { Authorization: `Basic ${auth}`, "content-type": "application/x-www-form-urlencoded" },
        body: "grant_type=client_credentials",
      });
      const access = token.json && token.json.access_token;
      if (!access) return result(this.id, false, this.attribution, { items: [] }, { status: token.status, error: "token_failed" });
      const res = await request("https://api.eumetsat.int/data/browse/collections?format=json", {
        headers: { Authorization: `Bearer ${access}`, accept: "application/json" },
      });
      const links = (res.json && res.json.links) || [];
      const items = links.filter((link) => link && (link.datasetTitle || link.title) && String(link.rel || "").includes("collection")).slice(0, 15).map((link) => ({
        title: link.datasetTitle || link.title,
        id: link.title,
      }));
      return result(this.id, res.ok, this.attribution, { items, count: items.length }, { status: res.status, error: res.ok ? "" : "upstream" });
    },
  },
  {
    id: "usgs-earthquakes",
    needs_key: false,
    keys: [],
    verified: true,
    attribution: "U.S. Geological Survey Earthquake Hazards Program. U.S. public domain.",
    // VERIFIED: FDSN event query
    async run(q) {
      const url = `https://earthquake.usgs.gov/fdsnws/event/1/query?format=geojson&latitude=${q.lat}&longitude=${q.lon}&maxradiuskm=800&limit=25&orderby=time`;
      const res = await request(url, { headers: { "user-agent": "VISIO-X-geocore (local)" } });
      const features = (res.json && res.json.features) || [];
      return result(this.id, res.ok, this.attribution, { type: "FeatureCollection", features, count: features.length }, { status: res.status });
    },
  },
  {
    id: "eonet",
    needs_key: false,
    keys: [],
    verified: true,
    attribution: "NASA Earth Observatory Natural Event Tracker (EONET).",
    // VERIFIED: /api/v3/events
    async run(q) {
      const bbox = `${q.west},${q.south},${q.east},${q.north}`;
      let res = await request(`https://eonet.gsfc.nasa.gov/api/v3/events?status=open&limit=15&bbox=${bbox}`);
      let events = (res.json && res.json.events) || [];
      if (res.ok && !events.length) {
        res = await request("https://eonet.gsfc.nasa.gov/api/v3/events?status=open&limit=10");
        events = (res.json && res.json.events) || [];
      }
      const features = [];
      events.forEach((event) => {
        const geo = event.geometry && event.geometry[0];
        if (!geo || geo.type !== "Point") return;
        features.push({
          type: "Feature",
          geometry: { type: "Point", coordinates: geo.coordinates },
          properties: { title: event.title, provider: "eonet" },
        });
      });
      return result(this.id, res.ok, this.attribution, { type: "FeatureCollection", features, items: events.map((event) => ({ title: event.title })), count: features.length }, { status: res.status });
    },
  },
  {
    id: "gdacs",
    needs_key: false,
    keys: [],
    verified: false,
    attribution: "Global Disaster Alert and Coordination System (GDACS).",
    // UNVERIFIED: events4app JSON is what the GDACS app calls; the stable public document is the RSS feed.
    async run() {
      const res = await request("https://www.gdacs.org/gdacsapi/api/events/geteventlist/events4app?eventlist=EQ,TC,FL,VO,WF,DR");
      const raw = Array.isArray(res.json && res.json.features) ? res.json.features : [];
      const features = raw.slice(0, 25).map((feature) => {
        const props = feature.properties || {};
        const coords = feature.geometry && feature.geometry.coordinates;
        const pair = Array.isArray(coords) ? [Number(coords[0]), Number(coords[1])] : [];
        return {
          type: "Feature",
          geometry: { type: "Point", coordinates: pair },
          properties: {
            title: props.name || props.eventname || props.description || "GDACS event",
            provider: "gdacs",
          },
        };
      }).filter((feature) => feature.geometry.coordinates.every(Number.isFinite));
      const items = features.map((feature) => ({ title: feature.properties.title }));
      return result(this.id, res.ok, this.attribution, { type: "FeatureCollection", features, items, count: features.length }, { status: res.status, error: res.ok ? "" : "upstream" });
    },
  },
  {
    id: "nws",
    needs_key: false,
    keys: [],
    verified: true,
    attribution: "NOAA National Weather Service (api.weather.gov).",
    // VERIFIED: /points/{lat},{lon} requires a User-Agent
    async run(q) {
      const res = await request(`https://api.weather.gov/points/${q.lat.toFixed(4)},${q.lon.toFixed(4)}`, {
        headers: { "user-agent": "VISIO-X-geocore (local development)", accept: "application/geo+json" },
      });
      const props = (res.json && res.json.properties) || {};
      return result(this.id, res.ok, this.attribution, {
        items: props.relativeLocation ? [props.relativeLocation.properties] : [],
        forecast: props.forecast || "",
        count: props.forecast ? 1 : 0,
      }, { status: res.status });
    },
  },
  {
    id: "gibs",
    needs_key: false,
    keys: [],
    verified: true,
    attribution: "NASA Global Imagery Browse Services (GIBS).",
    // VERIFIED: WMTS GoogleMapsCompatible MODIS true color
    async run(q) {
      const z = 2;
      const n = 2 ** z;
      const x = Math.min(n - 1, Math.max(0, Math.floor(((q.lon + 180) / 360) * n)));
      const rad = (q.lat * Math.PI) / 180;
      const y = Math.min(n - 1, Math.max(0, Math.floor((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2 * n)));
      const date = new Date(Date.now() - 21 * 86400000).toISOString().slice(0, 10);
      const tile = `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/MODIS_Terra_CorrectedReflectance_TrueColor/default/${date}/GoogleMapsCompatible_Level9/${z}/${y}/${x}.jpg`;
      const res = await request(tile);
      return result(this.id, res.ok, this.attribution, { tile, count: res.ok ? 1 : 0, items: res.ok ? [{ tile }] : [] }, { status: res.status });
    },
  },
];

const byId = new Map(adapters.map((adapter) => [adapter.id, adapter]));

export function listProviders() {
  return adapters.map((adapter) => ({
    name: adapter.id,
    needs_key: adapter.needs_key,
    key_present: adapter.needs_key ? present(adapter.keys) : false,
  }));
}

export async function runProvider(id, input) {
  const adapter = byId.get(id);
  if (!adapter) {
    return result(id, false, "", { items: [] }, { status: 404, error: "unknown_provider" });
  }
  const q = queryOf(input || {});
  const cacheKey = `${id}|${q.lat.toFixed(2)}|${q.lon.toFixed(2)}|${q.west.toFixed(2)}|${q.south.toFixed(2)}|${q.east.toFixed(2)}|${q.north.toFixed(2)}|${q.text || ""}`;
  const cached = cacheGet(cacheKey);
  if (cached) return cached;
  try {
    const value = await adapter.run(q);
    if (value.ok) cacheSet(cacheKey, value);
    return value;
  } catch (error) {
    return result(adapter.id, false, adapter.attribution, { items: [] }, {
      status: error.status || 502,
      error: redact(error.message || "request_failed"),
    });
  }
}

export function sampleCount(payload) {
  return countOf(payload && payload.data);
}

function send(res, status, body) {
  const json = JSON.stringify(body);
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "access-control-allow-origin": "*",
    "access-control-allow-methods": "GET, OPTIONS",
    "access-control-allow-headers": "content-type",
    "cache-control": "no-store",
  });
  res.end(json);
}

function listen() {
  const server = createServer((req, res) => {
    if (!req.url || !req.method) {
      send(res, 400, { ok: false });
      return;
    }
    if (req.method === "OPTIONS") {
      send(res, 204, {});
      return;
    }
    const url = new URL(req.url, `http://127.0.0.1:${PORT}`);
    if (req.method !== "GET") {
      send(res, 405, { ok: false, error: "method" });
      return;
    }
    if (url.pathname === "/health") {
      send(res, 200, { ok: true, service: "geocore" });
      return;
    }
    if (url.pathname === "/providers") {
      send(res, 200, { ok: true, providers: listProviders() });
      return;
    }
    const match = url.pathname.match(/^\/p\/([a-z0-9-]+)$/);
    if (match) {
      runProvider(match[1], {
        lat: url.searchParams.get("lat"),
        lon: url.searchParams.get("lon"),
        bbox: url.searchParams.get("bbox"),
        q: url.searchParams.get("q"),
      }).then((payload) => {
        const status = payload.status === 404 ? 404 : 200;
        send(res, status, payload);
      }).catch(() => {
        send(res, 200, result(match[1], false, "", { items: [] }, { status: 502, error: "request_failed" }));
      });
      return;
    }
    send(res, 404, { ok: false, error: "not_found" });
  });
  server.listen(PORT, "127.0.0.1", () => {
    console.log(`geocore listening on http://127.0.0.1:${PORT}`);
  });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) listen();
