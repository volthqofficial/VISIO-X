import { describe, expect, it } from "vitest";
import { BRAND, DESIGN_TOKENS_PACKAGE } from "./index.js";

describe("design tokens package", () => {
  it("names the product and keeps the slogan", () => {
    expect(DESIGN_TOKENS_PACKAGE).toBe("@visiox/design-tokens");
    expect(BRAND.name).toBe("VISIO-X");
    expect(BRAND.slogan).toBe("UNDERSTAND THE WORLD");
    expect(BRAND.wordmarkStatus).toBe("placeholder");
  });
});
