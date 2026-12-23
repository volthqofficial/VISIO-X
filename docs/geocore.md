# GEO CORE gateway

The gateway in `services/geocore/server.js` is plain Node (18 or newer). It uses the built-in `http` module and `fetch`. It does not install or import any npm package. API keys stay in the environment. The repository is public, so values are never committed, logged, or returned.

## Run

```bash
cp services/geocore/.env.example services/geocore/.env
node services/geocore/server.js
```

The process listens on `http://127.0.0.1:8787` (override with `PORT`).

Check it:

```bash
curl -s http://127.0.0.1:8787/health
curl -s http://127.0.0.1:8787/providers
curl -s "http://127.0.0.1:8787/p/usgs-earthquakes?lat=18.4655&lon=-66.1057"
```

`/providers` reports `key_present` as true or false. It never includes a key.

## Self-test

From the repo root:

```bash
npm run selftest
```

That calls every adapter (San Juan, Puerto Rico, unless `GEOCORE_TEST_LAT` and `GEOCORE_TEST_LON` are set) and prints `provider`, `status`, `http`, `ms`, and a sample count. Missing keys print `missing_key`. The command exits 0 either way, so CI does not need real keys.

## Adapters

Keyed adapters do nothing upstream until their variables are set.

| Provider | Env | Docs status |
| --- | --- | --- |
| nasa | `API_DATA_GOV_KEY` | VERIFIED (`api.nasa.gov/planetary/apod`; earth imagery was not responding) |
| census | `CENSUS_API_KEY` | VERIFIED (Census geocoder + ACS 5-year) |
| firms | `NASA_FIRMS_MAP_KEY` | VERIFIED (FIRMS area CSV) |
| eia | `EIA_API_KEY` | VERIFIED (EIA v2 series `ELEC.PRICE.PR-ALL.A`, US series if Puerto Rico is empty) |
| bls | `BLS_API_KEY` | VERIFIED (BLS public API v2) |
| bea | `BEA_USER_ID` | VERIFIED (BEA Regional GetData; US total when Puerto Rico returns 5xx) |
| geonames | `GEONAMES_USERNAME` | VERIFIED (`searchJSON` when `q` is set, otherwise `findNearbyPlaceNameJSON`) |
| openaq | `OPENAQ_API_KEY` | VERIFIED (OpenAQ v3 `/v3/locations`) |
| ocm | `OCM_API_KEY` | VERIFIED (Open Charge Map `/v3/poi`) |
| tomtom | `TOMTOM_API_KEY` | VERIFIED (traffic flow + nearby search) |
| earthdata | `EARTHDATA_TOKEN` (`EARTHDATA_USERNAME` is accepted and not required for CMR) | VERIFIED (CMR granules for MODIS short name `MOD13Q1` at the point) |
| cdse | `CDSE_CLIENT_ID`, `CDSE_CLIENT_SECRET` | VERIFIED (CDSE token + catalogue OData) |
| fred | `FRED_API_KEY` | VERIFIED (FRED series observations) |
| mobilitydb | `MOBILITYDB_REFRESH_TOKEN` | UNVERIFIED |
| ember | `EMBER_API_KEY` | VERIFIED (`/v1/electricity-generation/yearly`) |
| socrata | `SOCRATA_APP_TOKEN` | VERIFIED (Chicago crimes SODA `ijzp-q8t2`; the old NASA meteorite resource returns 404) |
| companies-house | `COMPANIES_HOUSE_API_KEY` | VERIFIED (company search, key as Basic username) |
| ads | `ADS_API_KEY` | UNVERIFIED |
| mapillary | `MAPILLARY_CLIENT_TOKEN` | VERIFIED (Mapillary Graph images; bbox clamped under 0.01 square degrees) |
| eumetsat | `EUMETSAT_CONSUMER_KEY`, `EUMETSAT_CONSUMER_SECRET` | VERIFIED (Data Store browse collections `links`) |
| usgs-earthquakes | none | VERIFIED (USGS FDSN) |
| eonet | none | VERIFIED (EONET v3) |
| gdacs | none | UNVERIFIED |
| nws | none | VERIFIED (`api.weather.gov/points`) |
| gibs | none | VERIFIED (GIBS WMTS tile) |

UNVERIFIED adapters still make one small request, but the path should be checked against the current official guide before you depend on the payload.

## Web app

`apps/web` calls `http://localhost:8787` unless `localStorage["visiox-geocore-url"]` is set. A request with no latitude or longitude uses San Juan (18.4655, -66.1057). The page reads the live map center and bounds, and asks again about 600ms after the map stops moving. Repeated views are cached for 10 minutes. Each provider call from the page waits about 10 seconds. The gateway itself waits 12 seconds. A non-2xx upstream response is `ok: false`.

If the gateway is down, the page keeps the mock feed, the MOCK DATA tag, and the existing “not connected” line. If it is up, earthquake toggles use the gateway first, live points are drawn for EONET, GDACS, FIRMS, OpenAQ, charging stations, and TomTom, and the discovery row uses those live titles. The MOCK DATA tag stays hidden while those live rows are showing. Place search uses GeoNames and flies to the tapped result. If GeoNames returns nothing, search falls back to the mock catalog.

### Direct browser calls (no gateway)

By the founder's explicit decision, after being warned of the risk, the keys the page needs for direct calls are committed in `apps/web/js/keys.js` (`window.VISIOX_KEYS`), and the repository stays public. Anyone can read them. Only `NASA_FIRMS_MAP_KEY`, `OPENAQ_API_KEY`, `OCM_API_KEY`, `TOMTOM_API_KEY`, and `GEONAMES_USERNAME` are included. Login-only secrets are not.

When `GET /health` on the gateway fails, `apps/web/js/geocore.js` calls EONET, GDACS, FIRMS, OpenAQ, Open Charge Map, TomTom, USGS earthquakes, and GeoNames search directly from the browser, using the same response shape as the gateway. Providers that fail, or that the browser blocks, keep the mock fallback. If no direct data arrives, the page marks itself down as before. When the gateway answers, the page still uses the gateway.
