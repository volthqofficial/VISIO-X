import { brand } from "@visiox/design-tokens";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("web shell", () => {
  it("uses a text wordmark placeholder and the slogan", () => {
    const source = readFileSync(new URL("./components/Wordmark.tsx", import.meta.url), "utf8");
    expect(source).toContain("brand.wordmarkLabel");
    expect(source).toContain("brand.slogan");
    expect(brand.wordmarkStatus).toBe("placeholder");
    expect(brand.slogan).toBe("UNDERSTAND THE WORLD");
  });
});
