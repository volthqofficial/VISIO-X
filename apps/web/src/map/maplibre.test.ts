import { describe, expect, it } from "vitest";
import { mapLibreVersion } from "./maplibre.js";

describe("map engine", () => {
  it("exposes a MapLibre version", () => {
    expect(mapLibreVersion().length).toBeGreaterThan(0);
  });
});
