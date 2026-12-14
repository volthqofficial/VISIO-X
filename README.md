# VISIO-X

Map-first client by VIREO-X. Development stage, local only, no paid services.

GEO CORE (`services/geocore`) is the only process that talks to data providers. Clients call GEO CORE. See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) and [docs/DECISIONS.md](docs/DECISIONS.md).

## Run locally

Requirements: Node.js 22+, pnpm 10.

```bash
pnpm install
pnpm dev
```

- Web: http://127.0.0.1:5173
- GEO CORE: http://127.0.0.1:8787

`pnpm dev` starts both. Health check: `curl -s http://127.0.0.1:8787/v1/health`

Copy `.env.example` to `.env` only if you need to override a variable. The example file lists names and has no values. Leave overrides empty to use the defaults in code. Never commit `.env`.

## Checks

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm --filter @visiox/web test:e2e
pnpm --filter web build:preview
```

CI runs those plus gitleaks, and fails if `apps/web/preview/index.html` is stale.

`apps/web/preview/index.html` is a single file you can open in Spck or any browser without Vite and without GEO CORE. Search and discovery in that file are the labeled mock catalog. The basemap is MapLibre demo tiles. The earthquake toggle reads the USGS public feed. See `apps/web/preview/README.md`.

## Layout

| Path | What it is |
| --- | --- |
| `apps/web` | React, Vite, MapLibre GL JS. `index.html` is the shell; `src/app-shell.ts` mounts it. |
| `services/geocore` | Fastify API gateway |
| `packages/contracts` | OpenAPI 3.1 and generated types |
| `packages/design-tokens` | Colour, type, material, and motion tokens |
| `docs` | Architecture and decisions |

Roadmap only, with no code in this repo: iOS (Swift, MapLibre Native, Ferrostar; needs macOS and Xcode), Android (Kotlin, Compose, MapLibre Android), and desktop (SwiftUI on macOS, Tauri 2 on Windows and Linux).

Search and discovery data in v1 is mock and labeled MOCK DATA in the UI. The USGS earthquake layer is live public-domain data fetched by GEO CORE. The development basemap is Natural Earth geometry via MapLibre demo tiles. Production basemap is self-hosted Protomaps PMTiles, which this repo does not provision.
