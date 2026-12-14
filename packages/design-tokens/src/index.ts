export { contrastRatio, relativeLuminance, WCAG_AA_NORMAL_TEXT, WCAG_AA_UI } from "./contrast.js";
export { renderCss } from "./css.js";
export {
  brand,
  direction,
  glass,
  mapSemantic,
  motion,
  palette,
  radius,
  schemeVariables,
  space,
  stepMotion,
  stepSpring,
  textOnSurface,
  type,
  rgba,
} from "./tokens.js";
export type { ColorScheme, Spring, SpringState, TextPair } from "./tokens.js";

/** @deprecated Use `brand`. Kept so existing imports of the package name stay valid. */
export const DESIGN_TOKENS_PACKAGE = "@visiox/design-tokens" as const;
export const BRAND = {
  name: "VISIO-X",
  slogan: "UNDERSTAND THE WORLD",
  wordmarkStatus: "placeholder",
} as const;
