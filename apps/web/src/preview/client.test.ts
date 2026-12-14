import { describe, expect, it } from "vitest";
import { fetchDiscovery, fetchPlace, searchPlaces } from "./client.js";

describe("file preview catalog", () => {
  it("labels search hits as mock data", async () => {
    const body = await searchPlaces("Tokyo");
    expect(body.results[0]?.title).toBe("Tokyo");
    expect(body.results[0]?.provenance.is_mock).toBe(true);
    expect(body.provenance.is_mock).toBe(true);
  });

  it("returns global discovery cards without GEO CORE", async () => {
    const body = await fetchDiscovery(new URLSearchParams({ context: "GLOBAL" }));
    expect(body.cards.length).toBeGreaterThan(0);
    expect(body.cards[0]?.provenance.is_mock).toBe(true);
    expect(body.cards[0]?.summary).toContain("Mock highlight");
  });

  it("loads a place by canonical id", async () => {
    const place = await fetchPlace("vx:place:mock:paris");
    expect(place.name).toBe("Paris");
    expect(place.provenance.is_mock).toBe(true);
  });
});
