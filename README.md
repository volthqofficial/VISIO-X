# VISIO-X

Map-first client by VIREO-X. Development stage, local only, no paid services.

GEO CORE (`services/geocore`) is the server gateway for providers. The web page in `apps/web` is plain HTML, CSS, and JavaScript with no build step: open `apps/web/index.html` in Spck or any browser. See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) and [docs/DECISIONS.md](docs/DECISIONS.md).

## Run locally

Requirements: Node.js 22+, pnpm 10.

```bash
pnpm install
pnpm dev
```

Open `apps/web/index.html` directly. There is no web build and no web dev server.

- GEO CORE: http://127.0.0.1:8787

`pnpm dev` starts GEO CORE. Health check: `curl -s http://127.0.0.1:8787/v1/health`

Copy `.env.example` to `.env` only if you need to override a variable. The example file lists names and has no values. Leave overrides empty to use the defaults in code. Never commit `.env`.

## Checks

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm test:e2e
```

CI runs those plus gitleaks. End-to-end tests open `apps/web/index.html` as a `file://` page in Chromium and WebKit.

Search and discovery in that page are the labeled mock catalog. The basemap is MapLibre demo tiles. The earthquake toggle reads the USGS public feed. MapLibre GL JS is vendored under `apps/web/vendor`.

## Layout

| Path | What it is |
| --- | --- |
| `apps/web` | No-build web shell. `index.html` links CSS and classic scripts. MapLibre GL JS is in `vendor/`. |
| `services/geocore` | Fastify API gateway |
| `packages/contracts` | OpenAPI 3.1 and generated types |
| `packages/design-tokens` | Colour, type, material, and motion tokens |
| `docs` | Architecture and decisions |

Roadmap only, with no code in this repo: iOS (Swift, MapLibre Native, Ferrostar; needs macOS and Xcode), Android (Kotlin, Compose, MapLibre Android), and desktop (SwiftUI on macOS, Tauri 2 on Windows and Linux).

Search and discovery data in the web page is mock and labeled MOCK DATA in the UI. The map chrome is a glass search pill, round Layers and Locate buttons, a drag handle for the sheet, and a floating glass nav. The USGS earthquake layer is live public-domain data the page fetches from the public feed. GEO CORE can still fetch that feed for other clients. The development basemap is muted Natural Earth geometry via MapLibre demo tiles. Production basemap is self-hosted Protomaps PMTiles, which this repo does not provision.
