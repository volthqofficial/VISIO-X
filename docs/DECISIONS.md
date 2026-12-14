# Decisions

## D1. pnpm workspaces, four clients, one gateway

The repo is a pnpm workspace. TypeScript packages (`apps/web`, `services/geocore`, `packages/contracts`, `packages/design-tokens`) share a lockfile and a CI pipeline. iOS, Android, and desktop stay as README placeholders until a machine with the native toolchain exists. Splitting them into separate repositories would hide the contract they all have to share.

## D2. GEO CORE is the provider boundary

Clients never call a third party and never hold a provider key. GEO CORE is a Fastify process. Secrets and override URLs arrive as environment variables. This keeps a future Photon or Valhalla process swappable on the server without shipping a new client, and it keeps keys out of browser bundles and mobile binaries.

## D3. Provenance on every record, mock is labeled

A single `Provenance` object is part of the contract. `is_mock` is mandatory, not implied by the provider name. The UI treats `is_mock: true` as a visible MOCK DATA label. That is how a development catalog can exist without being mistaken for Photon, OSM, or USGS output.

## D4. Canonical ids are `vx:place:{source}:{key}`

Place identity is assigned by GEO CORE. Clients request `/v1/places/{id}` with that id only. When Photon replaces the mock adapter, the source segment changes; the client path does not.

## D5. Development basemap is MapLibre demotiles; production is self-hosted PMTiles

`demotiles.maplibre.org` serves Natural Earth vectors, needs no key, and is published for development and CI. Country polygons are Natural Earth (public domain). The host is not a production tile service. Production basemap is self-hosted Protomaps PMTiles, which will carry OpenStreetMap ODbL attribution. GEO CORE returns the style, so the client does not hard-code a provider. Neither Google Maps Platform nor any paid tile service is a candidate.

## D6. First live layer is the USGS earthquake feed

The USGS GeoJSON summary feed for magnitude 2.5+ earthquakes over the past day is keyless, commercially usable, and U.S. public domain. GEO CORE fetches it server-side and attaches provenance (`provider: usgs`, `is_mock: false`). The client toggles it as a layer. GEO CORE does not synthesize earthquake events when the feed is down; it returns an error.

## D7. Search is global and, for now, mocked behind an interface

`GET /v1/search` is not viewport-bound. v1 answers from a mock `PlaceProvider` so the Home UI and the contract can be tested. Photon is the planned replacement. The mock catalog is synthetic development data, always `is_mock: true`. It is not a copy of a commercial places API.

## D8. Routing is an explicit 501

Valhalla is the planned routing engine and is not running. `GET /v1/routes` returns 501 with a clear message. The `Route` schema exists so the success body is specified before an engine is attached. The client shows that unavailable state. It does not draw a made-up line.

## D9. Weather, if added, uses MET Norway

The Open-Meteo free tier is non-commercial and is out of scope. A later weather feature should call MET Norway's Locationforecast service from GEO CORE, with the User-Agent and attribution their terms require. No weather endpoint is implemented in v1, and this repo does not invent one.

## D10. Budget is zero and the stage is local

No paid SaaS, no cloud deploy, no store listing. CI is GitHub Actions on the repository (install, lint, typecheck, unit tests, gitleaks). Datastores in the self-host plan (PostgreSQL/PostGIS, H3, DuckDB, Photon, Valhalla, PMTiles) are documented and not provisioned.

## D11. Design direction is ADAPTIVE and INTELLIGENT HYBRID

Approved product direction: progressive disclosure (ADAPTIVE) and cartography that keeps UI chrome separate from map semantics (INTELLIGENT HYBRID). Brand blue is UI chrome only. Map features use their own semantic colours. Light and dark follow the system. Electric Blue `#39A9FF` is the dark-mode accent. On Cloud `#F4F6F8` it fails contrast, so light mode uses `#0A6FD1`. Tokens live in `packages/design-tokens` and are exported as TypeScript values and CSS variables. Text sits on an opaque contrast guard over the map; `prefers-reduced-transparency` replaces the blur with that solid. Motion is a spring per interaction (sheet detent, camera fly-to, press), interruptible, aimed at 60fps and 120Hz, with `prefers-reduced-motion` snapping to the target. There is no logo; the wordmark is a text placeholder labeled as a placeholder. Slogan: UNDERSTAND THE WORLD.

## D12. Delivery is stacked and unmerged

Foundation, contracts and GEO CORE, design tokens, and the web Home land as four stacked pull requests. Each is installable and covered by CI. None is merged from this work.
