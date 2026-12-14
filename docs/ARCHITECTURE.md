# VISIO-X architecture

VISIO-X is a map-first client. VIREO-X builds it. This repository is the development-stage monorepo. Nothing here is deployed, published to an app store, or backed by a paid service.

## Rule: clients do not talk to providers

GEO CORE (`services/geocore`) is the server gateway. It holds configuration in environment variables. Variable names are listed in `.env.example`. Values are never committed. There is no secrets file and no key material in the repo.

The web shell in `apps/web` is opened as a file, including from Spck on iPhone, so it has no local server to proxy through. It fetches two keyless public sources itself: MapLibre demo tiles for the development basemap, and the USGS magnitude 2.5+ day feed when the earthquake layer is on. It does not embed provider keys. GEO CORE still exposes those same sources for other clients. Production basemap is self-hosted Protomaps PMTiles. See the basemap section below.

## Canonical place IDs

Every place GEO CORE returns has one id of the form `vx:place:{source}:{key}`. Clients store and request that id. They do not invent a second identifier from a provider response.

## Provenance

Every world record carries:

```ts
type Provenance = {
  provider: string;
  licence: string;
  attribution: string;
  retrieved_at: string; // ISO-8601
  freshness: string;
  coverage: string;
  is_mock: boolean;
};
```

`is_mock: true` means the record is a development stand-in, not a provider result. Clients must show a visible **MOCK DATA** label on any such record. Mock data is never presented as live, licensed, or complete.

GEO CORE does not invent provider payloads, permissions, or endpoints. Search and discovery that are not from a provider are marked `is_mock: true`.

## Layout

```
apps/web            Plain HTML, CSS, and classic JavaScript. No package.json.
services/geocore    TypeScript Node API gateway (Fastify)
packages/contracts  OpenAPI 3.1 and generated TypeScript types
packages/design-tokens
docs
```

pnpm workspaces wire `services/geocore`, `packages/contracts`, and `packages/design-tokens`. `apps/web` is not a package.

Roadmap, not in this repo: iOS (native Swift, MapLibre Native, Ferrostar; needs macOS and Xcode), Android (Kotlin, Jetpack Compose, MapLibre Android), and desktop (SwiftUI on macOS, Tauri 2 on Windows and Linux).

## GEO CORE

`services/geocore` is the only process allowed to call a data provider. The endpoints below are implemented. Search, places, and discovery use the mock `PlaceProvider`. The earthquake layer is fetched live from USGS. Spec: `packages/contracts`.

| Method | Path | Role |
| --- | --- | --- |
| GET | `/v1/health` | Process liveness |
| GET | `/v1/search` | Global search. Not limited to the current map view. Returns an intent and typed results. |
| GET | `/v1/places/{id}` | One place by canonical id |
| GET | `/v1/discovery` | Cards for `LOCAL`, `GLOBAL`, `SEARCH`, or `SELECTED_LOCATION` |
| GET | `/v1/map/style` | MapLibre style document the client should render |
| GET | `/v1/layers` | Layer catalogue |
| GET | `/v1/layers/{id}/data` | Layer payload, when the layer is served by GEO CORE |

Search, places, and discovery go through a `PlaceProvider` interface. The v1 implementation is a mock adapter (`is_mock: true`) so a self-hosted Photon geocoder can replace it later without changing the HTTP contract.

The earthquake layer is real. GEO CORE fetches the USGS magnitude 2.5+ past-day GeoJSON feed and re-serves it. Licence: USGS-authored data is in the U.S. public domain. Attribution shown to users: `Credit: U.S. Geological Survey`.

## Basemap

Development style data is Natural Earth country geometry served as vector tiles by the MapLibre demo tile set (`demotiles.maplibre.org`). That host is for development, tests, and demos. It is not a production basemap. Natural Earth is public domain; credit Natural Earth when the demo tiles are on screen.

The style GEO CORE returns also records the production attribution that will apply once the basemap moves: map data from OpenStreetMap contributors under the Open Database Licence, via self-hosted Protomaps PMTiles. Those tiles are not provisioned in this repo.

No Google Maps Platform product, no Mapbox token, and no other paid tile service is used.

## Self-host plan (not provisioned)

These stay as documents until someone runs them locally. This repo does not start them and does not ship accounts for them.

| Concern | Planned local component |
| --- | --- |
| Basemap | Protomaps PMTiles, served as static files |
| System of record | PostgreSQL with PostGIS |
| Spatial index | H3 |
| Local analytics | DuckDB |
| Geocoding | Photon (OpenStreetMap, ODbL), behind `PlaceProvider` |
| Routing | Valhalla. Not implemented. |
| Weather (later) | MET Norway Locationforecast. The Open-Meteo free tier is non-commercial and is excluded. |

## Exclusions

- Google Maps Platform (maps, places, routes, environment)
- Open-Meteo free tier (non-commercial). Weather, when built, uses MET Norway.
- Any paid or key-gated tile, geocoding, or routing API
- App Store and Play Store publishing (development stage)
- Cloud deploys

## Clients

`apps/web/index.html` is the web client. Open that file. There is no Vite build, no React runtime, and no module graph. Stylesheets are linked by area. A short script in the head sets the theme from `localStorage` before paint. Scripts at the end of the body are classic `script src` tags, in this order: MapLibre (vendored UMD), state, theme, map, location, search and discovery, bottom sheet, navigation, profile, catalog and feeds, then `js/app.js`. They share one global, `window.VisioX`.

The page has four views: map, marketplace, services, and you. The map screen is the map: a glass search pill floats at the top, and Layers and Locate are round glass icon buttons. There is no wordmark card and no zoom buttons on the map. Search suggestions come from the labeled mock catalog (`is_mock: true`, visible MOCK DATA) after at least one character. Choosing a suggestion flies the camera there and opens the place in the sheet. The sheet moves by dragging its handle, or with the arrow keys and Enter while that handle is focused. Dragging it up expands it over the map; the expanded sheet scrolls a mock Explore feed (Trending, Signature sights, Where to stay, Mark your calendars, Guides) labeled MOCK DATA, with sample names such as Sample Cafe and no photos. The handle always drags the sheet. A downward drag on the feed collapses it when that scroller is at the top, and a quick downward flick does too. The collapsed peek stays the handle and title. The bottom nav is the bottom row of that same glass panel. Marketplace, Services, and You open as their own panels over the map; the map stays mounted, the tab bar stays usable, and search, Layers, and Locate animate fully out. You is a Guest profile on this device: a photo can be stored locally, the name defaults to Guest, and Appearance follows the system until a Light or Dark choice is saved. VIREO-X Account Center is not connected. Glass cards (layers menu, location card, sheet, section panels) fade and scale in over about 340ms instead of popping in one frame. Globe view keeps a black starfield around the sphere. Standard map is a flat mercator view, stored in `localStorage`. Electric Blue is reserved for focus rings. The development basemap is a muted grey globe on demo tiles, with a compact MapLibre attribution control. The earthquake control fetches the USGS public feed in the browser and shows a status notice if that fetch fails. The layers menu still notes that production basemap is self-hosted Protomaps PMTiles. CSS variables start from `packages/design-tokens`. The web page does not import that package at runtime, because a `file://` page cannot resolve a workspace package.

## Secrets

CI runs gitleaks over the git history. `.env` files are gitignored. Do not commit feed snapshots that contain credentials (the USGS feed does not), private keys, or filled-in env files.
