import { describe, expect, it } from "vitest";
import { brand } from "./index.js";

describe("design tokens package", () => {
  it("names the product and keeps the slogan", () => {
    expect(brand.name).toBe("VISIO-X");
    expect(brand.slogan).toBe("UNDERSTAND THE WORLD");
    expect(brand.wordmarkStatus).toBe("placeholder");
  });
});
