import { describe, expect, it } from "vitest";
import { contrastRatio, WCAG_AA_NORMAL_TEXT } from "./contrast.js";
import { brand, glass, mapSemantic, palette, textOnSurface } from "./tokens.js";

const BRAND_BLUES = new Set([palette.electricBlue.toLowerCase(), palette.accentLight.toLowerCase()]);

describe("text contrast", () => {
  it("meets WCAG AA for every text token on every surface", () => {
    expect(textOnSurface.length).toBeGreaterThan(0);
    for (const pair of textOnSurface) {
      const ratio = contrastRatio(pair.foreground, pair.background);
      expect(ratio, `${pair.id} ${pair.foreground} on ${pair.background} = ${ratio.toFixed(2)}`).toBeGreaterThanOrEqual(
        pair.minimum,
      );
      expect(pair.minimum).toBeGreaterThanOrEqual(WCAG_AA_NORMAL_TEXT);
    }
  });

  it("keeps the approved palette", () => {
    expect(palette.obsidian).toBe("#090D12");
    expect(palette.graphite).toBe("#141B24");
    expect(palette.slate).toBe("#202B38");
    expect(palette.cloud).toBe("#F4F6F8");
    expect(palette.electricBlue).toBe("#39A9FF");
    expect(palette.accentLight).toBe("#0A6FD1");
  });

  it("does not use Electric Blue as text on Cloud", () => {
    expect(contrastRatio(palette.electricBlue, palette.cloud)).toBeLessThan(WCAG_AA_NORMAL_TEXT);
  });

  it("uses an opaque contrast guard and a solid reduced-transparency fallback", () => {
    expect(glass.contrastGuardDark).toBe(palette.graphite);
    expect(glass.contrastGuardLight).toBe(palette.cloud);
    expect(glass.fallbackDark).toBe(glass.contrastGuardDark);
    expect(glass.fallbackLight).toBe(glass.contrastGuardLight);
    expect(glass.alpha).toBeLessThan(1);
  });

  it("keeps map colours off the brand blues", () => {
    for (const scheme of [mapSemantic.dark, mapSemantic.light]) {
      for (const color of Object.values(scheme)) {
        expect(BRAND_BLUES.has(color.toLowerCase()), color).toBe(false);
      }
    }
  });

  it("uses a text wordmark placeholder and the slogan", () => {
    expect(brand.wordmark).toBe("VISIO-X");
    expect(brand.wordmarkStatus).toBe("placeholder");
    expect(brand.wordmarkLabel).toBe("Wordmark placeholder");
    expect(brand.slogan).toBe("UNDERSTAND THE WORLD");
  });
});
