import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("web shell", () => {
  it("uses a text wordmark placeholder and the slogan", () => {
    const source = readFileSync(new URL("./App.tsx", import.meta.url), "utf8");
    expect(source).toContain("Wordmark placeholder");
    expect(source).toContain("VISIO-X");
    expect(source).toContain("UNDERSTAND THE WORLD");
  });
});
