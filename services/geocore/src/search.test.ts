import { afterEach, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { buildApp } from "./app.js";

const NOW = new Date("2026-06-01T12:00:00.000Z");

describe("mock place adapter", () => {
  let app: FastifyInstance;

  afterEach(async () => {
    await app.close();
  });

  it("labels every search and discovery record as mock", async () => {
    app = buildApp({ now: () => NOW });
    const search = await app.inject({ method: "GET", url: "/v1/search?q=landmark" });
    const body = search.json();
    expect(body.intent).toBe("category");
    expect(body.provenance.is_mock).toBe(true);
    expect(body.results.length).toBeGreaterThan(0);
    for (const hit of body.results) {
      expect(hit.result_type).toBe("place");
      expect(hit.provenance.is_mock).toBe(true);
      expect(hit.place.provenance.is_mock).toBe(true);
      expect(hit.place.provenance.provider).toBe("visiox-mock");
    }
  });

  it("returns an empty unknown result instead of inventing a place", async () => {
    app = buildApp({ now: () => NOW });
    const response = await app.inject({ method: "GET", url: "/v1/search?q=zzzz-no-such-place" });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({ intent: "unknown", results: [] });
  });

  it("echoes coordinates without calling a geocoder", async () => {
    app = buildApp({ now: () => NOW });
    const response = await app.inject({ method: "GET", url: "/v1/search?q=10.5,-20.25" });
    const body = response.json();
    expect(body.intent).toBe("coordinate");
    expect(body.results[0]).toMatchObject({
      result_type: "coordinate",
      title: "Coordinates (unverified)",
      location: { lat: 10.5, lon: -20.25 },
    });
    expect(body.results[0].provenance.is_mock).toBe(true);
  });

  it("keeps global discovery stable when coordinates change", async () => {
    app = buildApp({ now: () => NOW });
    const a = await app.inject({ method: "GET", url: "/v1/discovery?context=GLOBAL&lat=1&lon=2" });
    const b = await app.inject({ method: "GET", url: "/v1/discovery?context=GLOBAL&lat=70&lon=80" });
    expect(a.json().cards.map((card: { id: string }) => card.id)).toEqual(
      b.json().cards.map((card: { id: string }) => card.id),
    );
  });

  it("reports an upstream failure without inventing earthquakes", async () => {
    const fetchImpl: typeof fetch = async () => new Response("nope", { status: 503 });
    app = buildApp({ now: () => NOW, fetchImpl });
    const response = await app.inject({ method: "GET", url: "/v1/layers/usgs-earthquakes/data" });
    expect(response.statusCode).toBe(502);
    expect(response.json().message).toContain("No earthquake records were synthesized");
  });
});
