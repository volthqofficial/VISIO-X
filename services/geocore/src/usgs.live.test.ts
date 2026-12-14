import { afterEach, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { buildApp } from "./app.js";

describe("USGS earthquake feed", () => {
  let app: FastifyInstance;

  afterEach(async () => {
    await app?.close();
  });

  it("serves the live public-domain summary feed", async () => {
    app = buildApp();
    const response = await app.inject({ method: "GET", url: "/v1/layers/usgs-earthquakes/data" });
    expect(response.statusCode).toBe(200);
    const body = response.json();
    expect(body.type).toBe("FeatureCollection");
    expect(body.provenance).toMatchObject({
      provider: "usgs",
      licence: "U.S. public domain",
      attribution: "Credit: U.S. Geological Survey",
      is_mock: false,
    });
    expect(Array.isArray(body.features)).toBe(true);
    expect(body.features.length).toBeGreaterThan(0);
    const feature = body.features[0];
    expect(feature.geometry.type).toBe("Point");
    expect(typeof feature.id).toBe("string");
    expect(typeof feature.properties.mag).toBe("number");
  }, 20000);
});
