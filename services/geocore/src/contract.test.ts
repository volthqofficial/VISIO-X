import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import $RefParser from "@apidevtools/json-schema-ref-parser";
import Ajv2020 from "ajv/dist/2020.js";
import addFormats from "ajv-formats";
import { parse } from "yaml";
import { afterEach, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import type { ValidateFunction } from "ajv";
import { readOpenApiDocument } from "@visiox/contracts";
import { buildApp } from "./app.js";
import { ROUTE_NOT_IMPLEMENTED } from "./httpError.js";

const NOW = new Date("2026-06-01T12:00:00.000Z");
const usgsSample = JSON.parse(
  readFileSync(fileURLToPath(new URL("../fixtures/usgs-m25-day.sample.json", import.meta.url)), "utf8"),
) as { features: { id: string }[] };

async function validators(): Promise<Record<string, ValidateFunction>> {
  const document = parse(readOpenApiDocument()) as object;
  const dereferenced = (await $RefParser.dereference(document)) as {
    components: { schemas: Record<string, object> };
  };
  const ajv = new Ajv2020({ allErrors: true, strict: false });
  addFormats(ajv);
  const compiled: Record<string, ValidateFunction> = {};
  for (const [name, schema] of Object.entries(dereferenced.components.schemas)) {
    compiled[name] = ajv.compile(schema);
  }
  return compiled;
}

function expectValid(validate: ValidateFunction, data: unknown): void {
  const ok = validate(data);
  expect(validate.errors ?? [], JSON.stringify(data)).toEqual([]);
  expect(ok).toBe(true);
}

describe("GEO CORE contract", () => {
  let app: FastifyInstance;
  const requiredSchemas = [
    "Place",
    "SearchResult",
    "Provenance",
    "Layer",
    "Route",
    "DiscoveryCard",
    "User",
    "Entitlement",
  ];

  afterEach(async () => {
    await app?.close();
  });

  it("validates every v1 response against the OpenAPI schemas", async () => {
    const schemas = await validators();
    for (const name of requiredSchemas) {
      expect(schemas[name], name).toBeTypeOf("function");
    }

    const fetchImpl: typeof fetch = async () =>
      new Response(JSON.stringify(usgsSample), {
        status: 200,
        headers: { "content-type": "application/json" },
      });

    app = buildApp({ now: () => NOW, fetchImpl });

    const health = await app.inject({ method: "GET", url: "/v1/health" });
    expect(health.statusCode).toBe(200);
    expectValid(schemas.Health!, health.json());

    const search = await app.inject({ method: "GET", url: "/v1/search?q=tokyo" });
    expect(search.statusCode).toBe(200);
    expectValid(schemas.SearchResult!, search.json());

    const withBbox = await app.inject({
      method: "GET",
      url: "/v1/search?q=tokyo&bbox=-10,20,40,80",
    });
    expect(withBbox.json()).toEqual(search.json());

    const missing = await app.inject({ method: "GET", url: "/v1/search" });
    expect(missing.statusCode).toBe(400);
    expectValid(schemas.Error!, missing.json());

    const place = await app.inject({ method: "GET", url: "/v1/places/vx:place:mock:paris" });
    expect(place.statusCode).toBe(200);
    expectValid(schemas.Place!, place.json());
    expect(place.json().provenance.is_mock).toBe(true);

    const absent = await app.inject({ method: "GET", url: "/v1/places/vx:place:mock:missing" });
    expect(absent.statusCode).toBe(404);
    expectValid(schemas.Error!, absent.json());

    const globalDiscovery = await app.inject({ method: "GET", url: "/v1/discovery?context=GLOBAL" });
    expect(globalDiscovery.statusCode).toBe(200);
    expectValid(schemas.DiscoveryResponse!, globalDiscovery.json());
    for (const card of globalDiscovery.json().cards) {
      expectValid(schemas.DiscoveryCard!, card);
      expect(card.provenance.is_mock).toBe(true);
    }

    const local = await app.inject({
      method: "GET",
      url: "/v1/discovery?context=LOCAL&lat=48.85&lon=2.35",
    });
    expect(local.statusCode).toBe(200);
    expectValid(schemas.DiscoveryResponse!, local.json());
    expect(local.json().cards[0].place_id).toBe("vx:place:mock:paris");

    const style = await app.inject({ method: "GET", url: "/v1/map/style?color_scheme=dark" });
    expect(style.statusCode).toBe(200);
    expectValid(schemas.MapStyle!, style.json());
    const styleBody = style.json();
    expect(styleBody.metadata.visiox.provenance.is_mock).toBe(false);
    expect(styleBody.metadata.visiox.development_only).toBe(true);
    expect(styleBody.metadata.visiox.provenance.attribution).toContain("Natural Earth");
    expect(styleBody.metadata.visiox.production_basemap).toContain("Protomaps");
    expect(styleBody.sources["natural-earth"].tiles[0]).toContain("demotiles.maplibre.org");

    const layers = await app.inject({ method: "GET", url: "/v1/layers" });
    expect(layers.statusCode).toBe(200);
    expectValid(schemas.LayerCollection!, layers.json());
    for (const layer of layers.json().layers) {
      expectValid(schemas.Layer!, layer);
    }

    const quakes = await app.inject({ method: "GET", url: "/v1/layers/usgs-earthquakes/data" });
    expect(quakes.statusCode).toBe(200);
    expectValid(schemas.LayerData!, quakes.json());
    const quakeBody = quakes.json();
    expect(quakeBody.provenance.is_mock).toBe(false);
    expect(quakeBody.provenance.licence).toContain("public domain");
    expect(quakeBody.provenance.attribution).toBe("Credit: U.S. Geological Survey");
    expect(quakeBody.features.map((feature: { id: string }) => feature.id)).toEqual(
      usgsSample.features.map((feature) => feature.id),
    );

    const routes = await app.inject({ method: "GET", url: "/v1/routes?from=a&to=b" });
    expect(routes.statusCode).toBe(501);
    expectValid(schemas.Error!, routes.json());
    expect(routes.json().message).toBe(ROUTE_NOT_IMPLEMENTED);

    expectValid(schemas.Route!, {
      id: "vx:route:none",
      status: "not_implemented",
      summary: "Schema reserved for Valhalla. Not returned by v1.",
      provenance: place.json().provenance,
    });
    expectValid(schemas.User!, {
      id: "vx:user:none",
      display_name: "Not served in v1",
      provenance: place.json().provenance,
    });
    expectValid(schemas.Entitlement!, {
      id: "vx:entitlement:none",
      user_id: "vx:user:none",
      feature: "routing",
      granted: false,
      provenance: place.json().provenance,
    });
  });
});
