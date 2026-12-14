import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { renderCss } from "./css.js";
import { palette, schemeVariables } from "./tokens.js";

describe("css variables", () => {
  it("matches the committed stylesheet", () => {
    const committed = readFileSync(new URL("../styles.css", import.meta.url), "utf8");
    expect(committed).toBe(renderCss());
  });

  it("follows the system scheme and publishes both fallbacks", () => {
    const css = renderCss();
    expect(css).toContain("prefers-color-scheme: dark");
    expect(css).toContain("prefers-reduced-transparency: reduce");
    expect(css).toContain("prefers-reduced-motion: reduce");
    expect(css).toContain(palette.electricBlue);
    expect(css).toContain(palette.accentLight);
    expect(css).toContain(schemeVariables("dark")["--vx-color-accent"]);
    expect(css).toContain("var(--vx-glass-fallback)");
    expect(css).toContain("--vx-contrast-guard");
  });
});