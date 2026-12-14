# Decisions

## D1. pnpm workspaces, four clients, one gateway

The repo is a pnpm workspace. The working packages are `apps/web`, `services/geocore`, `packages/contracts`, and `packages/design-tokens`. They share a lockfile and a CI pipeline. iOS, Android, and desktop are roadmap notes in the architecture doc, not trees in this repo.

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

## D8. Routing is not in this tree

Valhalla is the planned routing engine. There is no route endpoint and no route line in the client. The SERVICES destination says that no provider is connected.

## D9. Weather, if added, uses MET Norway

The Open-Meteo free tier is non-commercial and is out of scope. A later weather feature should call MET Norway's Locationforecast service from GEO CORE, with the User-Agent and attribution their terms require. No weather endpoint is implemented in v1, and this repo does not invent one.

## D10. Budget is zero and the stage is local

No paid SaaS, no cloud deploy, no store listing. CI is GitHub Actions on the repository (install, lint, typecheck, unit tests, gitleaks). Datastores in the self-host plan (PostgreSQL/PostGIS, H3, DuckDB, Photon, Valhalla, PMTiles) are documented and not provisioned.

## D11. Design direction is ADAPTIVE and INTELLIGENT HYBRID

Approved product direction: progressive disclosure (ADAPTIVE) and cartography that keeps UI chrome separate from map semantics (INTELLIGENT HYBRID). Brand blue is UI chrome only. Map features use their own semantic colours. Light and dark follow the system. Electric Blue `#39A9FF` is the dark-mode accent. On Cloud `#F4F6F8` it fails contrast, so light mode uses `#0A6FD1`. Tokens live in `packages/design-tokens` and are exported as TypeScript values and CSS variables. Text sits on an opaque contrast guard over the map; `prefers-reduced-transparency` replaces the blur with that solid. Motion is a spring per interaction (sheet detent, camera fly-to, press), interruptible, aimed at 60fps and 120Hz, with `prefers-reduced-motion` snapping to the target. There is no logo; the wordmark is a text placeholder labeled as a placeholder. Slogan: UNDERSTAND THE WORLD.

## D12. Delivery is stacked and unmerged

Foundation, contracts and GEO CORE, design tokens, and the web Home land as four stacked pull requests. Each is installable and covered by CI. None is merged from this work.

## D13. The web client is plain JavaScript with no build (2026-12-13)

The founder develops on iPhone in Spck Editor and opens `apps/web/index.html` directly. On 2026-12-13 the web client moved from Vite, React, and TypeScript to plain HTML, CSS, and classic scripts so that file runs with no build step. Modules share `window.VisioX`. MapLibre GL JS is vendored as the standard UMD build. The trade-off is that the web page has no TypeScript type checks. GEO CORE, contracts, and design tokens stay typed. Because the page has no local server, it fetches MapLibre demo tiles and the public USGS earthquake feed itself. GEO CORE remains the gateway for other clients.

## D14. Home chrome is neutral glass (2026-12-14)

Founder feedback: the first Home was too blue and put too much on the map. The map screen no longer carries a wordmark card, zoom buttons, or Collapsed/Half/Expanded buttons. Search is a floating glass pill. Layers and Locate are round glass icon buttons. The sheet is drag-only, with the handle also taking arrow keys and Enter. The bottom nav is a floating glass pill; the active item is a lighter grey highlight, not a blue fill. Electric Blue stays on focus rings and small indicators. The development basemap is a near-black neutral: dark water, grey land, thin coastlines. Earthquake marks are amber and sized by magnitude. The page is still plain HTML, CSS, and classic scripts.

## D15. The sheet and the nav are one glass panel (2026-12-14)

The location prompt is a centered glass card, the same material as the search pill. The bottom nav sits inside the sheet as its bottom row, so the phone has one floating panel instead of a bar plus a card. Globe view uses a neutral black sky, not MapLibre's default blue atmosphere, and a static-or-slow starfield in the space around the globe. Standard map is mercator, remembered in `localStorage`, with no stars. There is still no account system: the YOU tab is an empty avatar circle until a photo URL is provided.

## D16. Round 4 refines the round 2 home in place (2026-12-14)

Round 3 was reverted because it redesigned too much of the home. Round 4 keeps that restored layout, palette, type, search pill, stars, globe and standard map, earthquake layer, and the layers-menu basemap note. It only adds: a 2×2 services icon, full-screen Marketplace, Services, and You panels (map and tab bar stay), frosted card entrance and exit so the layers menu does not pop in one frame, and an expanded-sheet mock Explore feed. Mock cards are `is_mock` and carry a visible MOCK DATA tag. Empty marketplace and services copy stays honest. `prefers-reduced-motion` shortens the card motion to a fade.

## D17. You is a local profile, and Appearance starts on System (2026-12-14)

The You panel follows the founder's profile layout, adapted to this app: avatar, editable Guest name, member since, VIREO-X Account Center, and More from VIREO-X. Account Center and More from VIREO-X are not connected, so they say coming soon. There is no experiment stats row, activity chart, or square icon tile. A chosen photo and name stay in `localStorage` on this device. With no saved theme, Appearance is System and follows `prefers-color-scheme`, including a live change. A saved Light or Dark choice still wins. Card edges are a faint hairline plus a top inner highlight. The layers close control is a circle.
