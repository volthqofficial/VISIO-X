# VISIO-X architecture

VISIO-X is a map-first client. VIREO-X builds it. This repository is the development-stage monorepo. Nothing here is deployed, published to an app store, or backed by a paid service.

## Rule: clients do not talk to providers

The web client calls GEO CORE (`services/geocore`) only. It does not embed provider keys, provider SDKs, or direct provider URLs of its own choosing.

GEO CORE holds configuration in environment variables. Variable names are listed in `.env.example`. Values are never committed. There is no secrets file and no key material in the repo.

The one development exception is the basemap: GEO CORE returns a MapLibre style whose tile URLs point at a keyless development source. The client renders that style. It does not pick the source. Production replaces those URLs with self-hosted Protomaps PMTiles. See the basemap section below.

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
apps/web            TypeScript, React, Vite, MapLibre GL JS
services/geocore    TypeScript Node API gateway (Fastify)
packages/contracts  OpenAPI 3.1 and generated TypeScript types
packages/design-tokens
docs
```

pnpm workspaces wire those packages together.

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

`apps/web/preview/index.html` is a committed single-file build of that shell for opening in Spck or as a `file://` page. It does not call GEO CORE. Search and discovery are the labeled mock catalog, the basemap is the MapLibre demo tiles, and the earthquake toggle reads the USGS public feed. Regenerate it with `pnpm --filter web build:preview`.

`apps/web` is the client. `index.html` is the shell: theme is applied before paint, stylesheets are linked by area, and `#root` is the React mount. `src/app-shell.ts` is the module entry. It wires state, theme, the map, location, search and discovery, the bottom sheet, navigation, and the GEO CORE client, then mounts React. React renders the four views (MAP, MARKETPLACE, SERVICES, YOU) as sections. Mock records show a MOCK DATA label. Design tokens come from `packages/design-tokens`. API types come from `packages/contracts`.

## Secrets

CI runs gitleaks over the git history. `.env` files are gitignored. Do not commit feed snapshots that contain credentials (the USGS feed does not), private keys, or filled-in env files.
